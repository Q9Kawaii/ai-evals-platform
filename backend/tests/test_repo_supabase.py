"""SupabaseRepo against a mocked PostgREST: right tables, user filters, service key never leaked."""

import json

import httpx
import pytest
import respx

from app.core.scoring.metrics import ResultRow
from app.db.repo import MemoryRepo, RepoError, SaveRequest, SupabaseRepo, app_name

SUPA = "https://proj.supabase.co"
REST = f"{SUPA}/rest/v1"
SERVICE = "service-role-secret-value"
APP_ID = "11111111-1111-1111-1111-111111111111"
RUN_ID = "22222222-2222-2222-2222-222222222222"


def req() -> SaveRequest:
    return SaveRequest(user_id="u1", url="https://bot.example.com/ask", body_template="{}",
                       response_path="answer", app_type="chatbot", label="v1",
                       tests=[{"id": "t1"}], metrics={"overall_score": 70.0},
                       results=[ResultRow(test_id="t1", question="q", expected_answer="e",
                                          category="factual", passed=True, relevance=5)],
                       created_at=1_700_000_000.0)


@respx.mock
async def test_save_run_writes_four_tables() -> None:
    apps = respx.post(f"{REST}/ai_apps").mock(return_value=httpx.Response(201, json=[{"id": APP_ID}]))
    sets = respx.post(f"{REST}/test_sets").mock(return_value=httpx.Response(201, json=[{"id": "s1"}]))
    runs = respx.post(f"{REST}/runs").mock(return_value=httpx.Response(201, json=[{"id": RUN_ID}]))
    res = respx.post(f"{REST}/results").mock(return_value=httpx.Response(201))
    rid = await SupabaseRepo(SUPA, SERVICE).save_run(req())
    assert rid == RUN_ID
    assert apps.calls[0].request.url.params["on_conflict"] == "user_id,url"
    assert json.loads(apps.calls[0].request.content)["headers"] == {}
    assert apps.calls[0].request.headers["apikey"] == SERVICE
    assert sets.called and runs.called
    row = json.loads(res.calls[0].request.content)[0]
    assert row["run_id"] == RUN_ID and row["user_id"] == "u1" and row["details"]["relevance"] == 5


@respx.mock
async def test_get_run_filters_by_user() -> None:
    route = respx.get(f"{REST}/runs").mock(return_value=httpx.Response(200, json=[]))
    assert await SupabaseRepo(SUPA, SERVICE).get_run("u1", RUN_ID) is None
    params = route.calls[0].request.url.params
    assert params["user_id"] == "eq.u1" and params["id"] == f"eq.{RUN_ID}"


@respx.mock
async def test_get_run_rejects_non_uuid_without_query() -> None:
    route = respx.get(f"{REST}/runs")
    assert await SupabaseRepo(SUPA, SERVICE).get_run("u1", "abc,or(1.eq.1)") is None
    assert not route.called


@respx.mock
async def test_error_does_not_leak_service_key() -> None:
    respx.get(f"{REST}/ai_apps").mock(return_value=httpx.Response(500, text="boom"))
    with pytest.raises(RepoError) as e:
        await SupabaseRepo(SUPA, SERVICE).list_apps("u1")
    assert SERVICE not in str(e.value)


@respx.mock
async def test_list_apps_summarises_latest_run() -> None:
    respx.get(f"{REST}/ai_apps").mock(return_value=httpx.Response(200, json=[{
        "id": APP_ID, "name": "bot", "url": "u", "app_type": "rag",
        "runs": [{"overall_score": 50, "created_at": "2026-01-01T00:00:00+00:00"},
                 {"overall_score": 80, "created_at": "2026-02-01T00:00:00+00:00"}]}]))
    out = await SupabaseRepo(SUPA, SERVICE).list_apps("u1")
    assert out[0].run_count == 2 and out[0].last_score == 80


def test_app_name() -> None:
    assert app_name("https://bot.example.com/ask") == "bot.example.com/ask"
    assert app_name("https://bot.example.com/") == "bot.example.com"


async def test_memory_repo_roundtrip_keeps_details() -> None:
    repo = MemoryRepo()
    rid = await repo.save_run(req())
    run = await repo.get_run("u1", rid)
    assert run and run.results[0].relevance == 5
    assert await repo.get_run("u2", rid) is None
