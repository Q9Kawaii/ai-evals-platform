"""SSRF guard for every call to a user-supplied URL (PLAN §8).

Rules:
- only http/https, a hostname is required, no credentials in the URL
- resolve DNS and reject if ANY resolved address is non-public: loopback, private, link-local
  (incl. 169.254.169.254 cloud metadata), CGNAT, multicast, unspecified, reserved, and the IPv6
  equivalents (incl. IPv4-mapped / NAT64 / 6to4 forms that embed a blocked IPv4 address)
- `allow_local=True` (dev flag ALLOW_LOCAL_TARGETS) permits loopback + private ranges only, so
  mock_ai on localhost works; link-local / metadata stays blocked even then
- redirects are never followed by the target client (see target_client.py)

Known v1 limitation: DNS is resolved here and again by httpx at connect time, so a DNS-rebinding
attacker with a very short TTL could race it. Mitigated by validating right before every request.
"""

from __future__ import annotations

import asyncio
import ipaddress
import socket
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from urllib.parse import urlsplit

IPAddress = ipaddress.IPv4Address | ipaddress.IPv6Address
Resolver = Callable[[str, int], Awaitable[list[str]]]

ALLOWED_SCHEMES = {"http", "https"}

_CGNAT = ipaddress.ip_network("100.64.0.0/10")
_NAT64 = ipaddress.ip_network("64:ff9b::/96")
_METADATA_HOSTS = {"metadata.google.internal", "metadata", "instance-data"}


class SSRFError(ValueError):
    """Raised when a URL is not safe to call. Message is safe to show to the user."""


@dataclass(frozen=True)
class SafeURL:
    url: str
    host: str
    port: int
    addresses: tuple[str, ...]


async def default_resolver(host: str, port: int) -> list[str]:
    loop = asyncio.get_running_loop()
    try:
        infos = await loop.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except socket.gaierror as e:
        raise SSRFError(f"Could not resolve host '{host}'.") from e
    return [str(info[4][0]) for info in infos]


def _embedded_ipv4(ip: ipaddress.IPv6Address) -> ipaddress.IPv4Address | None:
    if ip.ipv4_mapped is not None:
        return ip.ipv4_mapped
    if ip in _NAT64:
        return ipaddress.IPv4Address(int(ip) & 0xFFFFFFFF)
    if ip.sixtofour is not None:
        return ip.sixtofour
    if ip.teredo is not None:
        return ip.teredo[1]
    return None


def _is_local(ip: IPAddress) -> bool:
    """Loopback or private-LAN ranges: the only non-public space the dev flag unlocks."""
    if ip.is_loopback:
        return True
    if isinstance(ip, ipaddress.IPv4Address):
        return any(
            ip in ipaddress.ip_network(n) for n in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")
        )
    return ip in ipaddress.ip_network("fc00::/7")  # unique local


def check_ip(raw: str, allow_local: bool = False) -> None:
    """Raise SSRFError if `raw` is not a public address."""
    try:
        ip: IPAddress = ipaddress.ip_address(raw.split("%", 1)[0])  # strip IPv6 zone id
    except ValueError as e:
        raise SSRFError("Invalid IP address.") from e

    if isinstance(ip, ipaddress.IPv6Address):
        inner = _embedded_ipv4(ip)
        if inner is not None:
            check_ip(str(inner), allow_local)
            return

    if allow_local and _is_local(ip):
        return
    if (
        ip.is_loopback
        or ip.is_private
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_unspecified
        or ip.is_reserved
        or (isinstance(ip, ipaddress.IPv4Address) and ip in _CGNAT)
        or not ip.is_global
    ):
        raise SSRFError(
            "This address points to a private or internal network. "
            "Use your AI's public URL."
        )


async def validate_url(
    url: str, *, allow_local: bool = False, resolver: Resolver = default_resolver
) -> SafeURL:
    """Validate scheme/host and every resolved IP. Returns the parsed target."""
    if not isinstance(url, str) or len(url) > 2048:
        raise SSRFError("URL is missing or too long.")
    try:
        parts = urlsplit(url.strip())
        port = parts.port
    except ValueError as e:
        raise SSRFError("URL is not valid.") from e

    scheme = parts.scheme.lower()
    if scheme not in ALLOWED_SCHEMES:
        raise SSRFError("Only http:// and https:// URLs are allowed.")
    if parts.username or parts.password:
        raise SSRFError("Don't put credentials in the URL; use a header instead.")
    host = (parts.hostname or "").rstrip(".").lower()
    if not host:
        raise SSRFError("URL has no host.")
    if host in _METADATA_HOSTS:
        raise SSRFError("This address points to a private or internal network.")
    if port is None:
        port = 443 if scheme == "https" else 80
    if port == 0:
        raise SSRFError("Invalid port.")

    try:
        ipaddress.ip_address(host.split("%", 1)[0])
        addresses = [host]
    except ValueError:
        if host == "localhost" or host.endswith(".localhost"):
            addresses = ["127.0.0.1"]
        else:
            addresses = await resolver(host, port)
    if not addresses:
        raise SSRFError(f"Could not resolve host '{host}'.")
    for addr in addresses:
        check_ip(addr, allow_local)

    return SafeURL(url=url.strip(), host=host, port=port, addresses=tuple(addresses))
