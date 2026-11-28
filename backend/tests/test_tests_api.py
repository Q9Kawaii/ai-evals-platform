import json

from fastapi.testclient import TestClient

from app.core.gemini import GeminiError
from app.deps import get_llm_factory, limiter
from app.main import create_app
from tests.fakes import FakeLLM

KEY = "AIzaSyTESTKEY_abcdefghijklmnopqrstuv"
H = {"X-Gemini-Key": KEY}
BODY = {"description": {"purpose": "Bike rental helper"}, "n": 10}


def make(fake: FakeLLM) -> TestClient:
    limiter.reset()
    app = create_app()
    app.dependency_overrides[get_llm_factory] = lambda: (lambda key, model: fake)
    return TestClient(app)


def rows(n: int) -> str:
    return json.dumps([{"question": f"Q{i}", "expected_answer": "A", "category": "factual"}
                       for i in range(n)])


def test_generate_ok() -> None:
    r = make(FakeLLM([rows(10)])).post("/tests/generate", json=BODY, headers=H)
    assert r.status_code == 200 and len(r.json()["tests"]) == 10


def test_generate_needs_key() -> None:
    assert make(FakeLLM()).post("/tests/generate", json=BODY).status_code == 401


def test_generate_rejects_bad_n() -> None:
    r = make(FakeLLM()).post("/tests/generate", json={**BODY, "n": 7}, headers=H)
    assert r.status_code == 422


def test_generate_rejects_huge_sample() -> None:
    r = make(FakeLLM()).post("/tests/generate",
                             json={**BODY, "sample_text": "x" * 300_001}, headers=H)
    assert r.status_code == 413


def test_generate_bad_key_is_401_and_redacted() -> None:
    r = make(FakeLLM([GeminiError(f"bad {KEY}", 400)])).post(
        "/tests/generate", json=BODY, headers=H)
    assert r.status_code == 401 and KEY not in r.text


def test_generate_unusable_output_is_502() -> None:
    r = make(FakeLLM(["nope", "nope"])).post("/tests/generate", json=BODY, headers=H)
    assert r.status_code == 502
