"""Shared FastAPI dependencies. Overridable in tests via `app.dependency_overrides`."""

from slowapi import Limiter
from slowapi.util import get_remote_address

from app.core.ssrf import Resolver, default_resolver

limiter = Limiter(key_func=get_remote_address)


def get_resolver() -> Resolver:
    return default_resolver
