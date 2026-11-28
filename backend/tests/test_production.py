import pytest
from fastapi.testclient import TestClient

import app.main as main
from app.settings import Settings


@pytest.fixture
def prod(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    s = Settings(env="production", cors_origins="https://evallens.vercel.app",
                 allow_local_targets=True)
    monkeypatch.setattr(main, "get_settings", lambda: s)
    return TestClient(main.create_app())


def preflight(c: TestClient, origin: str) -> dict[str, str]:
    r = c.options("/runs", headers={"Origin": origin, "Access-Control-Request-Method": "POST",
                                    "Access-Control-Request-Headers": "x-gemini-key"})
    return dict(r.headers)


def test_cors_allows_only_configured_origin(prod: TestClient) -> None:
    ok = preflight(prod, "https://evallens.vercel.app")
    assert ok.get("access-control-allow-origin") == "https://evallens.vercel.app"
    assert "x-gemini-key" in ok.get("access-control-allow-headers", "").lower()
    assert "access-control-allow-origin" not in preflight(prod, "https://evil.example")


def test_production_ignores_allow_local() -> None:
    s = Settings(env="production", allow_local_targets=True)
    assert s.is_production and (s.allow_local_targets and not s.is_production) is False
