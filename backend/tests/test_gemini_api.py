import pytest
from fastapi.testclient import TestClient

from app.core.gemini import GeminiError
from app.deps import get_llm_factory, limiter
from app.main import create_app
from tests.fakes import FakeLLM

KEY = "AIzaSyTESTKEY_abcdefghijklmnopqrstuv"


def make(fake: FakeLLM) -> TestClient:
    limiter.reset()
    app = create_app()
    app.dependency_overrides[get_llm_factory] = lambda: (lambda key, model: fake)
    return TestClient(app)


def test_valid_key() -> None:
    r = make(FakeLLM(["ok"])).post("/gemini/test-key", headers={"X-Gemini-Key": KEY})
    assert r.status_code == 200 and r.json()["ok"] is True


def test_missing_key_header() -> None:
    assert make(FakeLLM()).post("/gemini/test-key").status_code == 401


@pytest.mark.parametrize("status,needle", [(400, "rejected"), (403, "rejected"), (429, "rate")])
def test_rejected_key_friendly_message(status: int, needle: str) -> None:
    fake = FakeLLM([GeminiError(f"bad {KEY}", status=status)])
    body = make(fake).post("/gemini/test-key", headers={"X-Gemini-Key": KEY}).json()
    assert body["ok"] is False and needle in body["error"] and KEY not in body["error"]


def test_other_error_is_redacted() -> None:
    fake = FakeLLM([GeminiError(f"boom {KEY}", status=500)])
    body = make(fake).post("/gemini/test-key", headers={"X-Gemini-Key": KEY}).json()
    assert body["ok"] is False and KEY not in body["error"]
