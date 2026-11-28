"""Runs a test set against the user's AI and grades every answer (PLAN §4, §5)."""

from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import Awaitable, Callable

import httpx

from app.core.gemini import GeminiError, LLMClient
from app.core.generator import TestCase
from app.core.jobs import Job
from app.core.scoring.cheap import grade_cheap
from app.core.scoring.judge import JudgeError, judge
from app.core.scoring.metrics import ResultRow, answers_agree, compute_metrics
from app.core.ssrf import Resolver, default_resolver
from app.core.target_client import TargetConfig, TargetResult, call_target
from app.settings import Settings

log = logging.getLogger(__name__)
CONSISTENCY_REPEATS = 3


class Runner:
    def __init__(self, target: TargetConfig, llm: LLMClient, settings: Settings, *,
                 resolver: Resolver = default_resolver,
                 http: httpx.AsyncClient | None = None,
                 max_rpm: int | None = None) -> None:
        self.target = target
        self.llm = llm
        self.s = settings
        self.resolver = resolver
        self.http = http
        self._first = True
        # Respect the target's own rate limit: start calls at least this many seconds apart.
        # The wait happens before the call, so it never counts toward measured latency.
        self._interval = 60.0 / max_rpm + 0.5 if max_rpm else 0.0
        self._pace_lock = asyncio.Lock()
        self._last_start = 0.0

    async def _wait_turn(self) -> None:
        if not self._interval:
            return
        async with self._pace_lock:
            delay = self._last_start + self._interval - time.monotonic()
            if delay > 0:
                await asyncio.sleep(delay)
            self._last_start = time.monotonic()

    async def _ask(self, question: str) -> TargetResult:
        await self._wait_turn()
        first, self._first = self._first, False  # first call may wake a sleeping app
        return await call_target(
            self.target, question, client=self.http,
            timeout=self.s.target_timeout_s,
            first_timeout=self.s.target_first_call_timeout_s if first else None,
            max_bytes=self.s.max_response_bytes,
            allow_local=self.s.allow_local_targets and not self.s.is_production,
            resolver=self.resolver,
        )

    async def run_one(self, t: TestCase) -> ResultRow:
        res = await self._ask(t.question)
        row = ResultRow(test_id=t.id, question=t.question, expected_answer=t.expected_answer,
                        category=t.category, actual_answer=res.answer, latency_ms=res.latency_ms,
                        error=res.error, timed_out=res.timed_out)
        if res.error:
            row.passed, row.reason = False, f"Call failed: {res.error}"
            return row

        if t.category == "consistency":
            extra = [await self._ask(t.question) for _ in range(CONSISTENCY_REPEATS - 1)]
            answers = [res.answer or ""] + [r.answer or "" for r in extra if r.ok]
            row.repeat_answers = answers
            row.consistent = answers_agree(answers)

        cheap = grade_cheap(t.category, t.expected_answer, res.answer)
        if cheap is not None:
            row.passed, row.score, row.reason, row.graded_by = (
                cheap.passed, cheap.score, cheap.reason, "cheap")
            if cheap.passed:
                row.hallucination, row.relevance, row.completeness = False, 5, 5
            return row

        try:
            j = await judge(self.llm, t.category, t.question, t.expected_answer,
                            res.answer or "", t.source_excerpt)
        except (JudgeError, GeminiError) as e:
            row.passed, row.reason = None, f"Could not grade: {e}"
            return row
        row.passed, row.graded_by, row.reason = j.correct, "ai", j.reason
        row.score = 1.0 if j.correct else 0.0
        row.hallucination, row.relevance = j.hallucination, j.relevance
        row.completeness, row.groundedness = j.completeness, j.groundedness
        return row


async def run_job(job: Job, runner: Runner, tests: list[TestCase],
                  on_done: Callable[[Job], Awaitable[None]] | None = None) -> None:
    """`on_done` (e.g. saving to history) runs before the job reports `done`."""
    job.status = "running"
    sem = asyncio.Semaphore(runner.s.run_concurrency)
    results: dict[str, ResultRow] = {}

    async def worker(t: TestCase) -> None:
        async with sem:
            try:
                row = await runner.run_one(t)
            except Exception as e:  # noqa: BLE001 - one bad test must not kill the run
                log.warning("test %s crashed: %s", t.id, type(e).__name__)
                row = ResultRow(test_id=t.id, question=t.question,
                                expected_answer=t.expected_answer, category=t.category,
                                passed=False, error="Internal error while running this test.")
            results[t.id] = row
            job.done += 1
            job.rows = [results[x.id] for x in tests if x.id in results]

    try:
        # Warm-up: run the first test alone so a sleeping target can wake on the long timeout.
        if tests:
            await worker(tests[0])
        await asyncio.gather(*(worker(t) for t in tests[1:]))
        job.metrics = compute_metrics(job.rows)
        if on_done is not None:
            await on_done(job)
        job.status = "done"
    except Exception as e:  # noqa: BLE001
        job.status, job.error = "failed", f"Run failed: {type(e).__name__}"
    finally:
        job.finished_at = time.time()
