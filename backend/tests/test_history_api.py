"""Accounts flow with MemoryRepo + real HS256 tokens: auto-save, save, history, share, CSV."""

import time

import httpx
import jwt
import pytest
import respx
from fastapi.testclient import TestClient

from app.core.jobs import JobStore
from app.db.repo import MemoryRepo
from app.deps import get_job_store, get_llm_factory, get_repo, get_resolver, limiter
from app.main import create_app
from app.settings import Settings, get_settings
from tests.fakes import FakeLLM

SECRET = "test-secret-that-is-long-enough-for-hs256-ok"
SUPA = "https://proj.supabase.co"
BOT = "https://bot.example.com/ask"
KEY = {"X-Gemini-Key": "AIzaSyTESTKEY_abcdefghijklmnopqrstuv"}
TESTS = [
    {"question": "Price?", "expected_answer": "12 dollars", "category": "factual"},
    {"question": "=cmd()", "expected_answer": "Should decline", "category": "out_of_scope"},
]


def token(sub: str) -> dict[str, str]:
    t = jwt.encode({"sub": sub, "aud": "authenticated", "iss": f"{SUPA}/auth/v1",
                    "exp": int(time.time()) + 600}, SECRET, algorithm="HS256")
    return {"Authorization": f"Bearer {t}"}


async def public_resolver(host: str, port: int) -> list[str]:
    return ["93.184.216.34"]


@pytest.fixture
def repo() -> MemoryRepo:
    return MemoryRepo()


@pytest.fixture
def api(repo: MemoryRepo):  # noqa: ANN201
    limiter.reset()
    app = create_app()
    store = JobStore()
    app.dependency_overrides[get_settings] = lambda: Settings(
        supabase_url=SUPA, supabase_jwt_secret=SECRET)  # type: ignore[arg-type]
    app.dependency_overrides[get_job_store] = lambda: store
    app.dependency_overrides[get_repo] = lambda: repo
    app.dependency_overrides[get_resolver] = lambda: public_resolver
    app.dependency_overrides[get_llm_factory] = lambda: (lambda k, m: FakeLLM())
    with respx.mock(assert_all_called=False) as mock:
        mock.post(BOT).mock(return_value=httpx.Response(
            200, json={"answer": "Sorry, I can only help with 12 dollars bikes."}))
        mock.route(host="testserver").pass_through()
        yield TestClient(app)


def start(api: TestClient, headers: dict[str, str]) -> str:
    r = api.post("/runs", json={"target": {"url": BOT}, "tests": TESTS, "label": "v1",
                                "description": {"purpose": "Bike shop helper"}},
                 headers={**KEY, **headers})
    assert r.status_code == 202, r.text
    return r.json()["run_id"]


def test_signed_in_run_is_auto_saved_and_listed(api: TestClient, repo: MemoryRepo) -> None:
    rid = start(api, token("alice"))
    run = api.get(f"/runs/{rid}").json()
    saved = run["saved_run_id"]
    assert saved and saved in repo.runs

    apps = api.get("/history/apps", headers=token("alice")).json()
    assert len(apps) == 1 and apps[0]["run_count"] == 1 and apps[0]["url"] == BOT
    runs = api.get(f"/history/apps/{apps[0]['id']}/runs", headers=token("alice")).json()
    assert runs[0]["id"] == saved and runs[0]["label"] == "v1"

    # saved run loads by its uuid for the owner only, after the live job is gone
    assert api.get(f"/runs/{saved}", headers=token("alice")).json()["results"]
    assert api.get(f"/runs/{saved}", headers=token("bob")).status_code == 404
    assert api.get(f"/runs/{saved}").status_code == 404


def test_history_is_per_user(api: TestClient) -> None:
    start(api, token("alice"))
    assert api.get("/history/apps", headers=token("bob")).json() == []


def test_history_needs_auth(api: TestClient) -> None:
    assert api.get("/history/apps").status_code == 401
    assert api.get("/history/apps", headers={"Authorization": "Bearer junk"}).status_code == 401
    assert api.get("/history/apps", headers={"Authorization": "Basic x"}).status_code == 401


def test_guest_run_then_save(api: TestClient, repo: MemoryRepo) -> None:
    rid = start(api, {})
    assert api.get(f"/runs/{rid}").json()["saved_run_id"] is None
    assert api.post(f"/runs/{rid}/save").status_code == 401
    r = api.post(f"/runs/{rid}/save", headers=token("carol"))
    assert r.status_code == 200 and r.json()["saved_run_id"] in repo.runs
    again = api.post(f"/runs/{rid}/save", headers=token("carol")).json()
    assert again["saved_run_id"] == r.json()["saved_run_id"] and len(repo.runs) == 1
    assert api.post(f"/runs/{rid}/save", headers=token("dave")).status_code == 403


def test_share_lifecycle(api: TestClient) -> None:
    rid = start(api, token("alice"))
    saved = api.get(f"/runs/{rid}").json()["saved_run_id"]
    assert api.post(f"/runs/{saved}/share", headers=token("bob")).status_code == 404
    tok = api.post(f"/runs/{saved}/share", headers=token("alice")).json()["share_token"]
    assert tok and len(tok) >= 20
    shared = api.get(f"/share/{tok}").json()
    assert shared["label"] == "v1" and shared["share_token"] is None
    assert shared["saved_run_id"] is None
    assert api.get(f"/share/{tok}/export.csv").status_code == 200
    assert api.delete(f"/runs/{saved}/share", headers=token("alice")).json()["share_token"] is None
    assert api.get(f"/share/{tok}").status_code == 404


def test_export_csv_guards_formulas(api: TestClient) -> None:
    rid = start(api, {})
    r = api.get(f"/runs/{rid}/export.csv")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    lines = r.text.splitlines()
    assert lines[0].startswith("test_id,category,question")
    assert any("'=cmd()" in line for line in lines)


def test_accounts_not_configured_returns_503() -> None:
    limiter.reset()
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        supabase_url=SUPA, supabase_jwt_secret=SECRET)  # type: ignore[arg-type]
    app.dependency_overrides[get_repo] = lambda: None
    r = TestClient(app).get("/history/apps", headers=token("alice"))
    assert r.status_code == 503
