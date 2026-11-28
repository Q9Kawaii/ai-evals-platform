"""Verify Supabase access tokens (PLAN §4).

Supports both Supabase signing setups:
  - legacy shared secret (HS256) via SUPABASE_JWT_SECRET
  - asymmetric signing keys (ES256/RS256) via the project's JWKS endpoint
"""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache

import jwt
from jwt import PyJWKClient

AUDIENCE = "authenticated"
LEEWAY_S = 30  # tolerate small clock differences between Supabase and this server


class AuthError(Exception):
    pass


@dataclass(frozen=True)
class User:
    id: str
    email: str | None = None


@lru_cache(maxsize=4)
def _jwks_client(url: str) -> PyJWKClient:
    return PyJWKClient(url, cache_keys=True, lifespan=3600)


def verify_token(token: str, *, supabase_url: str, jwt_secret: str | None,
                 jwks_client: PyJWKClient | None = None, leeway: int = LEEWAY_S) -> User:
    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError as e:
        raise AuthError("Malformed token.") from e
    alg = header.get("alg")
    issuer = f"{supabase_url.rstrip('/')}/auth/v1" if supabase_url else None
    options = {"require": ["exp", "sub"], "verify_iss": bool(issuer)}
    try:
        if alg == "HS256":
            if not jwt_secret:
                raise AuthError("Server can't verify HS256 tokens (no JWT secret set).")
            claims = jwt.decode(token, jwt_secret, algorithms=["HS256"], audience=AUDIENCE,
                                issuer=issuer, options=options, leeway=leeway)
        elif alg in ("ES256", "RS256"):
            if not supabase_url and jwks_client is None:
                raise AuthError("Server can't verify tokens (no Supabase URL set).")
            client = jwks_client or _jwks_client(
                f"{supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json")
            key = client.get_signing_key_from_jwt(token).key
            claims = jwt.decode(token, key, algorithms=[alg], audience=AUDIENCE, issuer=issuer,
                                options=options, leeway=leeway)
        else:
            raise AuthError("Unsupported token algorithm.")
    except jwt.ExpiredSignatureError as e:
        raise AuthError("Session expired. Please sign in again.") from e
    except jwt.PyJWTError as e:
        raise AuthError("Invalid session token.") from e
    return User(id=str(claims["sub"]), email=claims.get("email"))
