"""POST /runs, GET /runs/{id}/status, GET /runs/{id}, POST /runs/{id}/save,
GET /runs/{id}/export.csv (PLAN §4)."""

import logging
from datetime import datetime
from typing import Any

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from app.core.auth import User
from app.core.export import results_csv
from app.core.generator import AppType, Description, TestCase
from app.core.jobs import Job, JobStore
from app.core.runner import Runner, run_job
from app.core.scoring.metrics import ResultRow, compute_metrics
from app.core.ssrf import Resolver
from app.core.target_client import TargetConfig
from app.db.repo import Repo, RepoError, SaveRequest, StoredRun
from app.deps import (
    LLMFactory,
    gemini_key,
    get_job_store,
    get_llm_factory,
    get_repo,
    get_resolver,
    get_target_http,
    limiter,
    optional_user,
    require_repo,
    require_user,
)
from app.routers.connection import _check_template
from app.settings import Settings, get_settings

log = logging.getLogger(__name__)
router = APIRouter(prefix="/runs", tags=["runs"])

NOT_FOUND = "Run not found or expired (unsaved runs are kept for 2 hours)."


class RunIn(BaseModel):
    target: TargetConfig
    tests: list[TestCase] = Field(min_length=1)
    app_type: AppType = "chatbot"
    label: str | None = Field(default=None, max_length=120)
    description: Description | None = None
    max_rpm: int | None = Field(default=None, ge=1, le=600,
                                description="Your AI's rate limit, in requests per minute.")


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
    share_token: str | None = None


def job_out(job: Job) -> RunOut:
    return RunOut(run_id=job.id, status=job.status, app_type=job.app_type, label=job.label,
                  target_url=job.target_url, created_at=job.created_at, metrics=job.metrics,
                  results=job.rows, saved_run_id=job.saved_run_id)


def stored_out(r: StoredRun) -> RunOut:
    return RunOut(run_id=r.id, status="done", app_type=r.app_type, label=r.label,
                  target_url=r.url, created_at=datetime.fromisoformat(r.created_at).timestamp(),
                  metrics=r.metrics, results=r.results, saved_run_id=r.id,
                  share_token=r.share_token)


def save_request(job: Job, user_id: str) -> SaveRequest:
    return SaveRequest(user_id=user_id, url=job.target_url, method=job.method,
                       body_template=job.body_template, response_path=job.response_path,
                       app_type=job.app_type, description=job.description, label=job.label,
                       tests=job.tests, metrics=job.metrics, results=job.rows,
                       created_at=job.created_at)


async def run_and_save(job: Job, runner: Runner, tests: list[TestCase], repo: Repo | None) -> None:
    async def save(j: Job) -> None:
        if not (j.user_id and repo is not None):
            return
        try:
            j.saved_run_id = await repo.save_run(save_request(j, j.user_id))
        except RepoError as e:  # the run is still viewable; the user can retry "Save"
            log.warning("auto-save failed: %s", e)

    await run_job(job, runner, tests, on_done=save)


@router.post("", response_model=RunCreated, status_code=202)
@limiter.limit("5/minute")
async def create_run(
    request: Request,
    body: RunIn,
    background: BackgroundTasks,
    key: str = Depends(gemini_key),
    user: User | None = Depends(optional_user),
    settings: Settings = Depends(get_settings),
    factory: LLMFactory = Depends(get_llm_factory),
    resolver: Resolver = Depends(get_resolver),
    store: JobStore = Depends(get_job_store),
    http: httpx.AsyncClient | None = Depends(get_target_http),
    repo: Repo | None = Depends(get_repo),
) -> RunCreated:
    _check_template(body.target)
    if len(body.tests) > settings.max_tests_per_run:
        raise HTTPException(422, f"Too many tests (max {settings.max_tests_per_run}).")
    tests = [t.model_copy(update={"id": t.id or f"t{i}"}) for i, t in enumerate(body.tests, 1)]
    if len({t.id for t in tests}) != len(tests):
        raise HTTPException(422, "Test ids must be unique.")
    t = body.target
    job = store.create(
        len(tests), app_type=body.app_type, label=body.label, target_url=t.url,
        user_id=user.id if user else None, method=t.method, body_template=t.body_template,
        response_path=t.response_path,
        description=body.description.model_dump() if body.description else {},
        tests=[x.model_dump() for x in tests])
    runner = Runner(t, factory(key, settings.gemini_model), settings, resolver=resolver, http=http,
                    max_rpm=body.max_rpm)
    background.add_task(run_and_save, job, runner, tests, repo)
    return RunCreated(run_id=job.id, total=job.total)


def _get(store: JobStore, run_id: str) -> Job:
    job = store.get(run_id)
    if job is None:
        raise HTTPException(404, NOT_FOUND)
    return job


@router.get("/{run_id}/status", response_model=RunStatus)
async def run_status(run_id: str, store: JobStore = Depends(get_job_store)) -> RunStatus:
    job = store.get(run_id)
    if job is None:
        raise HTTPException(404, NOT_FOUND)
    partial = job.metrics if job.status == "done" else compute_metrics(list(job.rows))
    return RunStatus(run_id=job.id, status=job.status, done=job.done, total=job.total,
                     error=job.error, partial_metrics=partial)


async def _load_any(run_id: str, store: JobStore, user: User | None,
                    repo: Repo | None) -> RunOut:
    """A live job by its id, else a saved run owned by the signed-in user."""
    job = store.get(run_id)
    if job is not None:
        return job_out(job)
    if user and repo:
        try:
            stored = await repo.get_run(user.id, run_id)
        except RepoError as e:
            raise HTTPException(502, str(e)) from e
        if stored:
            return stored_out(stored)
    raise HTTPException(404, NOT_FOUND)


@router.get("/{run_id}", response_model=RunOut)
async def get_run(run_id: str, store: JobStore = Depends(get_job_store),
                  user: User | None = Depends(optional_user),
                  repo: Repo | None = Depends(get_repo)) -> RunOut:
    return await _load_any(run_id, store, user, repo)


@router.post("/{run_id}/save", response_model=RunOut)
async def save_run(run_id: str, store: JobStore = Depends(get_job_store),
                   user: User = Depends(require_user),
                   repo: Repo = Depends(require_repo)) -> RunOut:
    job = _get(store, run_id)
    if job.status != "done":
        raise HTTPException(409, "Wait for the run to finish before saving it.")
    if job.user_id and job.user_id != user.id:
        raise HTTPException(403, "This run belongs to another account.")
    if not job.saved_run_id:
        try:
            job.saved_run_id = await repo.save_run(save_request(job, user.id))
        except RepoError as e:
            raise HTTPException(502, str(e)) from e
        job.user_id = user.id
    return job_out(job)


@router.get("/{run_id}/export.csv")
async def export_csv(run_id: str, store: JobStore = Depends(get_job_store),
                     user: User | None = Depends(optional_user),
                     repo: Repo | None = Depends(get_repo)) -> Response:
    run = await _load_any(run_id, store, user, repo)
    return Response(results_csv(run.results), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": 'attachment; filename="evallens-run.csv"'})
