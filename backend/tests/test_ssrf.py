import pytest

from app.core.ssrf import SSRFError, check_ip, validate_url


def fake_resolver(mapping: dict[str, list[str]]):
    async def resolve(host: str, port: int) -> list[str]:
        if host not in mapping:
            raise SSRFError(f"Could not resolve host '{host}'.")
        return mapping[host]

    return resolve


PUBLIC = fake_resolver({"api.example.com": ["93.184.216.34"]})


# ---------- check_ip ----------

BLOCKED_IPS = [
    "127.0.0.1", "127.8.8.8",           # loopback
    "10.0.0.1", "172.16.5.4", "172.31.255.255", "192.168.1.1",  # private
    "169.254.169.254", "169.254.0.1",   # link-local / cloud metadata
    "100.64.0.1", "100.127.255.254",    # CGNAT
    "0.0.0.0", "0.1.2.3",               # unspecified / "this network"
    "224.0.0.1", "239.255.255.250",     # multicast
    "240.0.0.1", "255.255.255.255",     # reserved / broadcast
    "192.0.2.1", "198.18.0.1",          # documentation / benchmarking
    "::1", "::",                        # IPv6 loopback / unspecified
    "fe80::1", "fe80::1%eth0",          # IPv6 link-local (+ zone id)
    "fc00::1", "fd12:3456::1",          # IPv6 unique local
    "ff02::1",                          # IPv6 multicast
    "::ffff:127.0.0.1", "::ffff:169.254.169.254", "::ffff:10.0.0.1",  # IPv4-mapped
    "64:ff9b::7f00:1",                  # NAT64 -> 127.0.0.1
    "2002:7f00:0001::1",                # 6to4 -> 127.0.0.1
    "2002:a9fe:a9fe::1",                # 6to4 -> 169.254.169.254
]


@pytest.mark.parametrize("ip", BLOCKED_IPS)
def test_blocked_ips(ip: str) -> None:
    with pytest.raises(SSRFError):
        check_ip(ip)


@pytest.mark.parametrize("ip", ["93.184.216.34", "8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"])
def test_public_ips_allowed(ip: str) -> None:
    check_ip(ip)


@pytest.mark.parametrize("ip", ["127.0.0.1", "::1", "10.1.2.3", "192.168.0.10", "fd00::1"])
def test_allow_local_permits_loopback_and_private(ip: str) -> None:
    check_ip(ip, allow_local=True)


@pytest.mark.parametrize(
    "ip", ["169.254.169.254", "fe80::1", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::ffff:169.254.169.254"]
)
def test_allow_local_still_blocks_metadata_and_others(ip: str) -> None:
    with pytest.raises(SSRFError):
        check_ip(ip, allow_local=True)


def test_invalid_ip() -> None:
    with pytest.raises(SSRFError):
        check_ip("not-an-ip")


# ---------- validate_url ----------

async def test_public_url_ok() -> None:
    safe = await validate_url("https://api.example.com/v1/chat", resolver=PUBLIC)
    assert safe.host == "api.example.com"
    assert safe.port == 443
    assert safe.addresses == ("93.184.216.34",)


async def test_default_http_port() -> None:
    safe = await validate_url("http://api.example.com/ask", resolver=PUBLIC)
    assert safe.port == 80


@pytest.mark.parametrize(
    "url",
    [
        "ftp://api.example.com/x",
        "file:///etc/passwd",
        "gopher://api.example.com/",
        "javascript:alert(1)",
        "api.example.com/ask",          # no scheme
        "http://",                      # no host
        "",
        "http://user:pass@api.example.com/",
        "http://api.example.com:0/",
        "http://api.example.com:99999/",
        "http://" + "a" * 3000 + ".com/",
    ],
)
async def test_bad_urls(url: str) -> None:
    with pytest.raises(SSRFError):
        await validate_url(url, resolver=PUBLIC)


@pytest.mark.parametrize(
    "url",
    [
        "http://127.0.0.1:9000/ask",
        "http://localhost:9000/ask",
        "http://LOCALHOST./ask",
        "http://foo.localhost/ask",
        "http://169.254.169.254/latest/meta-data/",
        "http://[::1]/",
        "http://[::ffff:127.0.0.1]/",
        "http://0.0.0.0:8000/",
        "http://10.0.0.5/",
        "http://metadata.google.internal/computeMetadata/v1/",
    ],
)
async def test_internal_urls_blocked(url: str) -> None:
    with pytest.raises(SSRFError):
        await validate_url(url, resolver=PUBLIC)


async def test_hostname_resolving_to_private_blocked() -> None:
    resolver = fake_resolver({"evil.example.com": ["10.0.0.7"]})
    with pytest.raises(SSRFError):
        await validate_url("https://evil.example.com/", resolver=resolver)


async def test_any_private_address_in_set_blocks() -> None:
    resolver = fake_resolver({"mixed.example.com": ["93.184.216.34", "127.0.0.1"]})
    with pytest.raises(SSRFError):
        await validate_url("https://mixed.example.com/", resolver=resolver)


async def test_unresolvable_host() -> None:
    with pytest.raises(SSRFError):
        await validate_url("https://nope.invalid/", resolver=PUBLIC)


async def test_empty_resolution_blocked() -> None:
    with pytest.raises(SSRFError):
        await validate_url("https://empty.example.com/", resolver=fake_resolver({"empty.example.com": []}))


async def test_allow_local_lets_mock_ai_through() -> None:
    safe = await validate_url("http://localhost:9000/ask", allow_local=True, resolver=PUBLIC)
    assert safe.port == 9000


async def test_allow_local_still_blocks_metadata_url() -> None:
    with pytest.raises(SSRFError):
        await validate_url("http://169.254.169.254/", allow_local=True, resolver=PUBLIC)
