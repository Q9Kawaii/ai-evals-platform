import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from app.core.auth import AuthError, verify_token

URL = "https://abc.supabase.co"
SECRET = "test-secret-that-is-long-enough-for-hs256-ok"


def claims(**kw: object) -> dict:
    base = {"sub": "user-1", "email": "a@example.com", "aud": "authenticated",
            "iss": f"{URL}/auth/v1", "exp": int(time.time()) + 300}
    return {**base, **kw}


def test_hs256_valid() -> None:
    tok = jwt.encode(claims(), SECRET, algorithm="HS256")
    u = verify_token(tok, supabase_url=URL, jwt_secret=SECRET)
    assert u.id == "user-1" and u.email == "a@example.com"


def test_hs256_wrong_secret() -> None:
    tok = jwt.encode(claims(), "another-secret-that-is-long-enough-xxxxx", algorithm="HS256")
    with pytest.raises(AuthError):
        verify_token(tok, supabase_url=URL, jwt_secret=SECRET)


def test_expired() -> None:
    tok = jwt.encode(claims(exp=int(time.time()) - 120), SECRET, algorithm="HS256")
    with pytest.raises(AuthError, match="expired"):
        verify_token(tok, supabase_url=URL, jwt_secret=SECRET)


def test_wrong_audience_and_issuer() -> None:
    for bad in (claims(aud="anon"), claims(iss="https://evil.example/auth/v1")):
        with pytest.raises(AuthError):
            verify_token(jwt.encode(bad, SECRET, algorithm="HS256"), supabase_url=URL,
                         jwt_secret=SECRET)


def test_alg_none_rejected() -> None:
    tok = jwt.encode(claims(), key=None, algorithm="none")  # type: ignore[arg-type]
    with pytest.raises(AuthError):
        verify_token(tok, supabase_url=URL, jwt_secret=SECRET)


def test_malformed() -> None:
    with pytest.raises(AuthError):
        verify_token("not-a-jwt", supabase_url=URL, jwt_secret=SECRET)


def test_hs256_without_secret_configured() -> None:
    tok = jwt.encode(claims(), SECRET, algorithm="HS256")
    with pytest.raises(AuthError):
        verify_token(tok, supabase_url=URL, jwt_secret=None)


class FakeJWKS:
    def __init__(self, key: object) -> None:
        self.key = key

    def get_signing_key_from_jwt(self, token: str) -> "FakeJWKS":
        return self


def test_es256_via_jwks() -> None:
    priv = ec.generate_private_key(ec.SECP256R1())
    tok = jwt.encode(claims(), priv, algorithm="ES256")
    u = verify_token(tok, supabase_url=URL, jwt_secret=None,
                     jwks_client=FakeJWKS(priv.public_key()))  # type: ignore[arg-type]
    assert u.id == "user-1"


def test_es256_wrong_key() -> None:
    tok = jwt.encode(claims(), ec.generate_private_key(ec.SECP256R1()), algorithm="ES256")
    other = ec.generate_private_key(ec.SECP256R1()).public_key()
    with pytest.raises(AuthError):
        verify_token(tok, supabase_url=URL, jwt_secret=None,
                     jwks_client=FakeJWKS(other))  # type: ignore[arg-type]


def test_small_clock_skew_tolerated() -> None:
    tok = jwt.encode(claims(iat=int(time.time()) + 10), SECRET, algorithm="HS256")
    assert verify_token(tok, supabase_url=URL, jwt_secret=SECRET).id == "user-1"


def test_large_future_iat_rejected() -> None:
    tok = jwt.encode(claims(iat=int(time.time()) + 600), SECRET, algorithm="HS256")
    with pytest.raises(AuthError):
        verify_token(tok, supabase_url=URL, jwt_secret=SECRET)
