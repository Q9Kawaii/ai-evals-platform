import json

import httpx
import respx

from app.core.generator import TestCase
from app.core.jobs import JobStore
from app.core.runner import Runner, run_job
from app.core.target_client import TargetConfig
from app.settings import Settings
from tests.fakes import FakeLLM

URL = "https://bot.example.com/ask"
JUDGE_OK = json.dumps({"correct": True, "hallucination": False, "relevance": 4,
                       "completeness": 4, "groundedness": None, "reason": "fine"})


async def public_resolver(host: str, port: int) -> list[str]:
    return ["93.184.216.34"]


def runner(fake: FakeLLM) -> Runner:
    return Runner(TargetConfig(url=URL), fake, Settings(run_concurrency=2),
                  resolver=public_resolver)


def tc(i: int, cat: str, q: str, exp: str) -> TestCase:
    return TestCase(id=f"t{i}", question=q, expected_answer=exp, category=cat)  # type: ignore[arg-type]


@respx.mock
async def test_cheap_pass_skips_judge() -> None:
    respx.post(URL).mock(return_value=httpx.Response(200, json={"answer": "It costs 12 dollars."}))
    fake = FakeLLM()
    row = await runner(fake).run_one(tc(1, "factual", "Price?", "12 dollars"))
    assert row.passed and row.graded_by == "cheap" and fake.prompts == []


@respx.mock
async def test_unsure_goes_to_judge() -> None:
    respx.post(URL).mock(return_value=httpx.Response(200, json={"answer": "Maybe, it depends."}))
    fake = FakeLLM([JUDGE_OK])
    row = await runner(fake).run_one(tc(1, "reasoning", "Is it free?", "Yes after 3 days."))
    assert row.graded_by == "ai" and row.passed and row.relevance == 4


@respx.mock
async def test_target_error_recorded() -> None:
    respx.post(URL).mock(return_value=httpx.Response(404))
    row = await runner(FakeLLM()).run_one(tc(1, "factual", "Q", "A"))
    assert row.error and row.passed is False


@respx.mock
async def test_consistency_asks_three_times() -> None:
    route = respx.post(URL).mock(return_value=httpx.Response(200, json={"answer": "8 am to 6 pm"}))
    row = await runner(FakeLLM()).run_one(tc(1, "consistency", "Hours?", "8 am to 6 pm"))
    assert route.call_count == 3 and row.consistent is True and len(row.repeat_answers or []) == 3


@respx.mock
async def test_judge_failure_leaves_ungraded() -> None:
    respx.post(URL).mock(return_value=httpx.Response(200, json={"answer": "Maybe."}))
    row = await runner(FakeLLM(["bad", "bad"])).run_one(tc(1, "reasoning", "Q", "Yes because X"))
    assert row.passed is None and "Could not grade" in (row.reason or "")


@respx.mock
async def test_run_job_completes_with_metrics() -> None:
    respx.post(URL).mock(return_value=httpx.Response(200, json={"answer": "It costs 12 dollars."}))
    store = JobStore()
    tests = [tc(i, "factual", f"Q{i}", "12 dollars") for i in range(1, 6)]
    job = store.create(len(tests))
    await run_job(job, runner(FakeLLM()), tests)
    assert job.status == "done" and job.done == 5 and [r.test_id for r in job.rows] == [
        "t1", "t2", "t3", "t4", "t5"]
    assert job.metrics["accuracy"] == 100.0


def test_job_store_ttl() -> None:
    store = JobStore(ttl_s=0)
    job = store.create(1)
    job.created_at -= 1
    assert store.get(job.id) is None


def test_job_store_cap() -> None:
    store = JobStore(max_jobs=2)
    a = store.create(1)
    a.created_at -= 10
    store.create(1)
    store.create(1)
    assert len(store) == 2 and store.get(a.id) is None


@respx.mock
async def test_on_done_runs_before_status_done() -> None:
    respx.post(URL).mock(return_value=httpx.Response(200, json={"answer": "It costs 12 dollars."}))
    store = JobStore()
    job = store.create(1)
    seen: list[str] = []

    async def hook(j):  # noqa: ANN001, ANN202
        seen.append(j.status)

    await run_job(job, runner(FakeLLM()), [tc(1, "factual", "Q", "12 dollars")], on_done=hook)
    assert seen == ["running"] and job.status == "done"


@respx.mock
async def test_max_rpm_spaces_calls_without_inflating_latency(monkeypatch) -> None:  # noqa: ANN001
    import app.core.runner as rmod

    respx.post(URL).mock(return_value=httpx.Response(200, json={"answer": "12 dollars"}))
    clock = [1000.0]
    waits: list[float] = []

    async def fake_sleep(s: float) -> None:
        waits.append(s)
        clock[0] += s

    monkeypatch.setattr(rmod.asyncio, "sleep", fake_sleep)
    monkeypatch.setattr(rmod.time, "monotonic", lambda: clock[0])
    r = Runner(TargetConfig(url=URL), FakeLLM(), Settings(), resolver=public_resolver, max_rpm=6)
    for i in range(3):
        row = await r.run_one(tc(i, "factual", "Q", "12 dollars"))
        assert row.latency_ms is not None and row.latency_ms < 5000
    assert len(waits) == 2 and all(abs(w - 10.5) < 0.01 for w in waits)
