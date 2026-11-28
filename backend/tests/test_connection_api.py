import json

import httpx
import pytest
import respx
from fastapi.testclient import TestClient

from app.deps import get_resolver, limiter
from app.main import create_app
from app.settings import Settings, get_settings

URL = "https://bot.example.com/ask"


async def public_resolver(host: str, port: int) -> list[str]:
    return ["93.184.216.34"]


@pytest.fixture
def api() -> TestClient:
    limiter.reset()
    app = create_app()
    app.dependency_overrides[get_resolver] = lambda: public_resolver
    return TestClient(app)


@pytest.fixture
def mock_http():
    with respx.mock() as router:
        yield router


def test_connection_test_ok(api: TestClient, mock_http: respx.MockRouter) -> None:
    route = mock_http.post(URL).mock(return_value=httpx.Response(200, json={"data": {"reply": "Hi!"}}))
    r = api.post("/connection/test", json={"url": URL, "response_path": "data.reply"})
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] and body["answer"] == "Hi!" and body["latency_ms"] is not None
    assert json.loads(route.calls[0].request.content)["question"] == "Hello, what can you do?"


def test_connection_test_reports_error(api: TestClient, mock_http: respx.MockRouter) -> None:
    mock_http.post(URL).mock(return_value=httpx.Response(200, json={"other": 1}))
    body = api.post("/connection/test", json={"url": URL}).json()
    assert not body["ok"] and "other" in body["error"]


def test_connection_test_blocks_localhost(api: TestClient) -> None:
    body = api.post("/connection/test", json={"url": "http://localhost:9000/ask"}).json()
    assert not body["ok"] and "private" in body["error"]


def test_allow_local_ignored_in_production(api: TestClient) -> None:
    api.app.dependency_overrides[get_settings] = lambda: Settings(  # type: ignore[attr-defined]
        env="production", allow_local_targets=True
    )
    body = api.post("/connection/test", json={"url": "http://127.0.0.1:9000/ask"}).json()
    assert not body["ok"] and "private" in body["error"]


def test_bad_template_422(api: TestClient) -> None:
    r = api.post("/connection/test", json={"url": URL, "body_template": '{"q": {{question}}}'})
    assert r.status_code == 422


def test_missing_placeholder_422(api: TestClient) -> None:
    r = api.post("/connection/test", json={"url": URL, "body_template": '{"q": "x"}'})
    assert r.status_code == 422


def test_probe_returns_pairs(api: TestClient, mock_http: respx.MockRouter) -> None:

    def reply(request: httpx.Request) -> httpx.Response:
        q = json.loads(request.content)["question"]
        return httpx.Response(200, json={"answer": f"echo: {q}"})

    mock_http.post(URL).mock(side_effect=reply)
    r = api.post("/probe", json={"target": {"url": URL}, "n": 3})
    assert r.status_code == 200
    pairs = r.json()["pairs"]
    assert len(pairs) == 3
    assert all(p["answer"] == f"echo: {p['question']}" for p in pairs)


def test_probe_n_limits(api: TestClient) -> None:
    assert api.post("/probe", json={"target": {"url": URL}, "n": 9}).status_code == 422
