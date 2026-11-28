"""Shared FastAPI dependencies. Overridable in tests via `app.dependency_overrides`."""

from collections.abc import Callable
from typing import TYPE_CHECKING

from fastapi import Depends, Header, HTTPException
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.core.gemini import GeminiClient, LLMClient
from app.core.ssrf import Resolver, default_resolver

from app.core.auth import AuthError, User, verify_token
from app.db.repo import Repo, SupabaseRepo
from app.settings import Settings, get_settings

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


# --- accounts -----------------------------------------------------------------
_repo: Repo | None = None


def get_repo(settings: Settings = Depends(get_settings)) -> Repo | None:
    """None when Supabase isn't configured: guests still work, history endpoints return 503."""
    global _repo
    if _repo is None and settings.supabase_url and settings.supabase_service_role_key:
        _repo = SupabaseRepo(settings.supabase_url,
                             settings.supabase_service_role_key.get_secret_value())
    return _repo


def require_repo(repo: Repo | None = Depends(get_repo)) -> Repo:
    if repo is None:
        raise HTTPException(503, "Accounts aren't set up on this server yet.")
    return repo


def optional_user(authorization: str | None = Header(default=None),
                  settings: Settings = Depends(get_settings)) -> User | None:
    if not authorization:
        return None
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(401, "Use 'Authorization: Bearer <token>'.")
    secret = settings.supabase_jwt_secret.get_secret_value() if settings.supabase_jwt_secret else None
    try:
        return verify_token(token, supabase_url=settings.supabase_url, jwt_secret=secret,
                            leeway=settings.jwt_leeway_s)
    except AuthError as e:
        raise HTTPException(401, str(e)) from e


def require_user(user: User | None = Depends(optional_user)) -> User:
    if user is None:
        raise HTTPException(401, "Sign in to do this.")
    return user
