"""Shared FastAPI dependencies. Overridable in tests via `app.dependency_overrides`."""

from collections.abc import Callable
from typing import TYPE_CHECKING

from fastapi import Header, HTTPException
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.core.gemini import GeminiClient, LLMClient
from app.core.ssrf import Resolver, default_resolver

if TYPE_CHECKING:
    import httpx

    from app.core.jobs import JobStore

limiter = Limiter(key_func=get_remote_address)

LLMFactory = Callable[[str, str], LLMClient]


def get_resolver() -> Resolver:
    return default_resolver


def get_llm_factory() -> LLMFactory:
    """Returns `(api_key, model) -> client`. Tests override this with a fake."""
    return lambda key, model: GeminiClient(key, model)


def gemini_key(x_gemini_key: str | None = Header(default=None)) -> str:
    """User's own key from the `X-Gemini-Key` header. Never logged or stored."""
    if not x_gemini_key or not x_gemini_key.strip():
        raise HTTPException(status_code=401, detail="Missing X-Gemini-Key header.")
    return x_gemini_key.strip()


def get_job_store() -> "JobStore":
    from app.core.jobs import store

    return store


def get_target_http() -> "httpx.AsyncClient | None":
    """HTTP client for calls to the user's AI. None = a fresh client per call. Tests inject one."""
    return None
