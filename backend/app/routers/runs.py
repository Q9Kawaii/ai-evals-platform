"""POST /runs, GET /runs/{id}/status, GET /runs/{id} (PLAN §4)."""

from typing import Any

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from app.core.generator import AppType, TestCase
from app.core.jobs import Job, JobStore
from app.core.runner import Runner, run_job
from app.core.scoring.metrics import ResultRow, compute_metrics
from app.core.ssrf import Resolver
from app.core.target_client import TargetConfig
from app.deps import (
    LLMFactory,
    gemini_key,
    get_job_store,
    get_llm_factory,
    get_resolver,
    get_target_http,
    limiter,
)
from app.routers.connection import _check_template
from app.settings import Settings, get_settings

router = APIRouter(prefix="/runs", tags=["runs"])

NOT_FOUND = "Run not found or expired (unsaved runs are kept for 2 hours)."


class RunIn(BaseModel):
    target: TargetConfig
    tests: list[TestCase] = Field(min_length=1)
    app_type: AppType = "chatbot"
    label: str | None = Field(default=None, max_length=120)


class RunCreated(BaseModel):
    run_id: str
    total: int


class RunStatus(BaseModel):
    run_id: str
    status: str
    done: int
    total: int
    error: str | None
    partial_metrics: dict[str, Any]


class RunOut(BaseModel):
    run_id: str
    status: str
    app_type: str
    label: str | None
    target_url: str
    created_at: float
    metrics: dict[str, Any]
    results: list[ResultRow]
    saved_run_id: str | None = None


def job_out(job: Job) -> RunOut:
    return RunOut(run_id=job.id, status=job.status, app_type=job.app_type, label=job.label,
                  target_url=job.target_url, created_at=job.created_at, metrics=job.metrics,
                  results=job.rows, saved_run_id=job.saved_run_id)


@router.post("", response_model=RunCreated, status_code=202)
@limiter.limit("5/minute")
async def create_run(
    request: Request,
    body: RunIn,
    background: BackgroundTasks,
    key: str = Depends(gemini_key),
    settings: Settings = Depends(get_settings),
    factory: LLMFactory = Depends(get_llm_factory),
    resolver: Resolver = Depends(get_resolver),
    store: JobStore = Depends(get_job_store),
    http: httpx.AsyncClient | None = Depends(get_target_http),
) -> RunCreated:
    _check_template(body.target)
    if len(body.tests) > settings.max_tests_per_run:
        raise HTTPException(422, f"Too many tests (max {settings.max_tests_per_run}).")
    tests = [t.model_copy(update={"id": t.id or f"t{i}"}) for i, t in enumerate(body.tests, 1)]
    if len({t.id for t in tests}) != len(tests):
        raise HTTPException(422, "Test ids must be unique.")
    job = store.create(len(tests), app_type=body.app_type, label=body.label,
                       target_url=body.target.url)
    runner = Runner(body.target, factory(key, settings.gemini_model), settings,
                    resolver=resolver, http=http)
    background.add_task(run_job, job, runner, tests)
    return RunCreated(run_id=job.id, total=job.total)


def _get(store: JobStore, run_id: str) -> Job:
    job = store.get(run_id)
    if job is None:
        raise HTTPException(404, NOT_FOUND)
    return job


@router.get("/{run_id}/status", response_model=RunStatus)
async def run_status(run_id: str, store: JobStore = Depends(get_job_store)) -> RunStatus:
    job = _get(store, run_id)
    partial = job.metrics if job.status == "done" else compute_metrics(list(job.rows))
    return RunStatus(run_id=job.id, status=job.status, done=job.done, total=job.total,
                     error=job.error, partial_metrics=partial)


@router.get("/{run_id}", response_model=RunOut)
async def get_run(run_id: str, store: JobStore = Depends(get_job_store)) -> RunOut:
    return job_out(_get(store, run_id))
