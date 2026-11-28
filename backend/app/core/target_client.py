"""Calls the user's AI: body templating, response-path extraction, timing, retries (PLAN §2, §8).

Header values may hold the user's own secrets, so they are never logged or echoed in errors.
"""

from __future__ import annotations

import asyncio
import json
import time
from typing import Any, Literal
from urllib.parse import quote

import httpx
from pydantic import BaseModel, Field, field_validator

from app.core.ssrf import Resolver, SSRFError, default_resolver, validate_url

PLACEHOLDER = "{{question}}"
RETRY_STATUS = {429, 500, 502, 503, 504}


class TargetConfig(BaseModel):
    url: str = Field(max_length=2048)
    method: Literal["POST", "GET", "PUT"] = "POST"
    headers: dict[str, str] = Field(default_factory=dict)
    body_template: str = Field(default='{"question": "{{question}}"}', max_length=20_000)
    response_path: str = Field(default="answer", max_length=300)

    @field_validator("method", mode="before")
    @classmethod
    def _upper(cls, v: Any) -> Any:
        return v.upper() if isinstance(v, str) else v

    @field_validator("headers")
    @classmethod
    def _limit_headers(cls, v: dict[str, str]) -> dict[str, str]:
        if len(v) > 20:
            raise ValueError("Too many headers (max 20).")
        for k in v:
            if k.lower() in {"host", "content-length", "transfer-encoding", "connection"}:
                raise ValueError(f"Header '{k}' can't be set.")
        return v


class TargetResult(BaseModel):
    answer: str | None = None
    latency_ms: int | None = None
    status_code: int | None = None
    error: str | None = None
    timed_out: bool = False
    attempts: int = 0

    @property
    def ok(self) -> bool:
        return self.error is None


class TargetError(Exception):
    def __init__(self, message: str, *, retryable: bool = False, timed_out: bool = False,
                 status_code: int | None = None) -> None:
        super().__init__(message)
        self.retryable = retryable
        self.timed_out = timed_out
        self.status_code = status_code


# ---------- templating ----------

def render_body(template: str, question: str) -> str:
    """Insert the question JSON-escaped, so quotes/newlines can't break the user's JSON."""
    if PLACEHOLDER not in template:
        raise ValueError("Body template must contain {{question}}.")
    escaped = json.dumps(question, ensure_ascii=False)[1:-1]
    return template.replace(PLACEHOLDER, escaped)


def render_url(url: str, question: str) -> str:
    return url.replace(PLACEHOLDER, quote(question, safe=""))


def validate_template(template: str) -> None:
    """Template must render to valid JSON."""
    try:
        json.loads(render_body(template, "test"))
    except json.JSONDecodeError as e:
        raise ValueError(f"Body template is not valid JSON: {e.msg}.") from e


# ---------- response path ----------

def extract_path(data: Any, path: str) -> str:
    """Dot-notation lookup: `answer`, `data.reply`, `choices.0.message.content`. Empty = whole body."""
    cur = data
    for part in [p for p in path.strip().split(".") if p] if path.strip() else []:
        if isinstance(cur, list):
            try:
                cur = cur[int(part)]
            except (ValueError, IndexError) as e:
                raise KeyError(f"'{part}' is not a valid index in the response list.") from e
        elif isinstance(cur, dict):
            if part not in cur:
                keys = ", ".join(list(cur.keys())[:10])
                raise KeyError(f"Key '{part}' not found. Available keys: {keys or 'none'}.")
            cur = cur[part]
        else:
            raise KeyError(f"Can't look up '{part}' inside a {type(cur).__name__}.")
    if cur is None:
        raise KeyError("The value at the response path is null.")
    return cur if isinstance(cur, str) else json.dumps(cur, ensure_ascii=False)


# ---------- HTTP ----------

async def _read_limited(resp: httpx.Response, max_bytes: int) -> bytes:
    buf = bytearray()
    async for chunk in resp.aiter_bytes():
        buf.extend(chunk)
        if len(buf) > max_bytes:
            raise TargetError(f"Response is larger than {max_bytes // 1_000_000} MB.")
    return bytes(buf)


async def _attempt(
    client: httpx.AsyncClient, cfg: TargetConfig, question: str, timeout: float, max_bytes: int,
    allow_local: bool, resolver: Resolver,
) -> tuple[str, int]:
    url = render_url(cfg.url, question)
    await validate_url(url, allow_local=allow_local, resolver=resolver)  # re-check every call

    headers = dict(cfg.headers)
    content: str | None = None
    if cfg.method != "GET":
        content = render_body(cfg.body_template, question)
        if not any(k.lower() == "content-type" for k in headers):
            headers["Content-Type"] = "application/json"

    try:
        async with client.stream(
            cfg.method, url, headers=headers, content=content, timeout=timeout,
            follow_redirects=False,
        ) as resp:
            raw = await _read_limited(resp, max_bytes)
            status = resp.status_code
    except httpx.TimeoutException as e:
        raise TargetError(f"Timed out after {int(timeout)} s.", retryable=True, timed_out=True) from e
    except httpx.TransportError as e:
        raise TargetError(f"Could not connect ({type(e).__name__}).", retryable=True) from e

    if 300 <= status < 400:
        raise TargetError(f"Got a redirect ({status}); use the final URL directly.", status_code=status)
    if status >= 400:
        snippet = raw[:200].decode("utf-8", "replace")
        raise TargetError(f"Your AI returned HTTP {status}: {snippet}",
                          retryable=status in RETRY_STATUS, status_code=status)
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as e:
        raise TargetError("Your AI didn't return JSON.", status_code=status) from e
    try:
        return extract_path(data, cfg.response_path), status
    except KeyError as e:
        raise TargetError(f"Response path '{cfg.response_path}': {e.args[0]}", status_code=status) from e


async def call_target(
    cfg: TargetConfig,
    question: str,
    *,
    client: httpx.AsyncClient | None = None,
    timeout: float = 30.0,
    first_timeout: float | None = None,
    retries: int = 2,
    backoff_s: float = 1.0,
    max_bytes: int = 1_000_000,
    allow_local: bool = False,
    resolver: Resolver = default_resolver,
) -> TargetResult:
    """Send one question. Never raises; failures come back in `TargetResult.error`."""
    owns = client is None
    client = client or httpx.AsyncClient()
    result = TargetResult()
    try:
        for attempt in range(retries + 1):
            result.attempts = attempt + 1
            t = first_timeout if (attempt == 0 and first_timeout) else timeout
            start = time.perf_counter()
            try:
                answer, status = await _attempt(client, cfg, question, t, max_bytes, allow_local,
                                                resolver)
                result.answer, result.status_code, result.error = answer, status, None
                result.timed_out = False
                result.latency_ms = int((time.perf_counter() - start) * 1000)
                return result
            except SSRFError as e:
                result.error = str(e)
                return result
            except ValueError as e:  # bad template
                result.error = str(e)
                return result
            except TargetError as e:
                result.error, result.timed_out = str(e), e.timed_out
                result.status_code = e.status_code
                result.latency_ms = int((time.perf_counter() - start) * 1000)
                if not e.retryable or attempt == retries:
                    return result
            await asyncio.sleep(backoff_s * (2**attempt))
        return result
    finally:
        if owns:
            await client.aclose()
