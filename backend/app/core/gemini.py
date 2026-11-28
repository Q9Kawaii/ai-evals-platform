"""Thin Gemini REST client: global semaphore, backoff on 429/5xx, key redaction, mockable.

Talks to the public `generateContent` REST endpoint with httpx (no SDK), so tests can mock it
with respx or swap the whole client via the `LLMClient` protocol.
"""

from __future__ import annotations

import asyncio
import json
import random
import re
from typing import Any, Protocol

import httpx

API_BASE = "https://generativelanguage.googleapis.com/v1beta"

# One shared limiter for all Gemini calls in this process (free-tier friendly).
_SEMAPHORE = asyncio.Semaphore(4)
_RETRY_STATUS = {429, 500, 502, 503, 504}

_KEY_PATTERN = re.compile(r"(?:AIza|AQ\.)[0-9A-Za-z_\-]{20,}")


class GeminiError(Exception):
    """Gemini call failed. `status` is the HTTP status if there was one."""

    def __init__(self, message: str, status: int | None = None) -> None:
        super().__init__(message)
        self.status = status


def redact(text: str, key: str | None = None) -> str:
    """Remove the given key and anything that looks like a Google API key."""
    if key:
        text = text.replace(key, "[REDACTED]")
    return _KEY_PATTERN.sub("[REDACTED]", text)


class LLMClient(Protocol):
    async def generate(self, prompt: str, *, json_mode: bool = False,
                       temperature: float = 0.4) -> str: ...


class GeminiClient:
    def __init__(self, api_key: str, model: str, *, timeout: float = 60.0, max_retries: int = 3,
                 base_delay: float = 1.0, http: httpx.AsyncClient | None = None) -> None:
        if not api_key or not api_key.strip():
            raise GeminiError("Missing Gemini API key.", status=401)
        self._key = api_key.strip()
        self.model = model
        self._timeout = timeout
        self._max_retries = max_retries
        self._base_delay = base_delay
        self._http = http

    async def generate(self, prompt: str, *, json_mode: bool = False,
                       temperature: float = 0.4) -> str:
        payload: dict[str, Any] = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": temperature},
        }
        if json_mode:
            payload["generationConfig"]["responseMimeType"] = "application/json"
        data = await self._post(payload)
        return _extract_text(data)

    async def _post(self, payload: dict[str, Any]) -> dict[str, Any]:
        url = f"{API_BASE}/models/{self.model}:generateContent"
        headers = {"x-goog-api-key": self._key, "Content-Type": "application/json"}
        last: GeminiError | None = None
        for attempt in range(self._max_retries + 1):
            try:
                async with _SEMAPHORE:
                    if self._http is not None:
                        resp = await self._http.post(url, json=payload, headers=headers,
                                                     timeout=self._timeout)
                    else:
                        async with httpx.AsyncClient() as c:
                            resp = await c.post(url, json=payload, headers=headers,
                                                timeout=self._timeout)
            except httpx.TimeoutException:
                last = GeminiError("Gemini request timed out.", status=None)
            except httpx.HTTPError as e:
                last = GeminiError(redact(f"Gemini network error: {e}", self._key))
            else:
                if resp.status_code == 200:
                    try:
                        return resp.json()
                    except json.JSONDecodeError as e:
                        raise GeminiError("Gemini returned invalid JSON.", 502) from e
                msg = redact(_error_message(resp), self._key)
                if resp.status_code not in _RETRY_STATUS:
                    raise GeminiError(msg, status=resp.status_code)
                last = GeminiError(msg, status=resp.status_code)
            if attempt < self._max_retries:
                delay = self._base_delay * (2 ** attempt) + random.uniform(0, self._base_delay / 2)
                await asyncio.sleep(delay)
        assert last is not None
        raise last


def _error_message(resp: httpx.Response) -> str:
    try:
        err = resp.json().get("error", {})
        detail = err.get("message") or err.get("status") or ""
    except (json.JSONDecodeError, AttributeError):
        detail = ""
    return f"Gemini error {resp.status_code}: {detail[:300]}".strip()


def _extract_text(data: dict[str, Any]) -> str:
    try:
        parts = data["candidates"][0]["content"]["parts"]
        text = "".join(p.get("text", "") for p in parts)
    except (KeyError, IndexError, TypeError) as e:
        reason = (data.get("promptFeedback") or {}).get("blockReason")
        raise GeminiError(f"Gemini returned no text{f' (blocked: {reason})' if reason else ''}.",
                          502) from e
    if not text.strip():
        raise GeminiError("Gemini returned an empty answer.", 502)
    return text
