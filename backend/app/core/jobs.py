"""In-memory run store with TTL (PLAN §4). A server restart loses in-flight runs (v1 limitation)."""

from __future__ import annotations

import secrets
import time
from dataclasses import dataclass, field
from typing import Any, Literal

from app.core.scoring.metrics import ResultRow

Status = Literal["queued", "running", "done", "failed"]


@dataclass
class Job:
    id: str
    total: int
    app_type: str = "chatbot"
    label: str | None = None
    target_url: str = ""
    user_id: str | None = None
    status: Status = "queued"
    done: int = 0
    rows: list[ResultRow] = field(default_factory=list)
    metrics: dict[str, Any] = field(default_factory=dict)
    error: str | None = None
    created_at: float = field(default_factory=time.time)
    finished_at: float | None = None
    saved_run_id: str | None = None
    # what's needed to save the run to history (header values are never kept)
    method: str = "POST"
    body_template: str = ""
    response_path: str = "answer"
    description: dict[str, Any] = field(default_factory=dict)
    tests: list[dict[str, Any]] = field(default_factory=list)


class JobStore:
    def __init__(self, ttl_s: int = 7200, max_jobs: int = 500) -> None:
        self.ttl_s = ttl_s
        self.max_jobs = max_jobs
        self._jobs: dict[str, Job] = {}

    def create(self, total: int, **kw: Any) -> Job:
        self.prune()
        if len(self._jobs) >= self.max_jobs:
            oldest = min(self._jobs.values(), key=lambda j: j.created_at)
            self._jobs.pop(oldest.id, None)
        job = Job(id=secrets.token_urlsafe(12), total=total, **kw)
        self._jobs[job.id] = job
        return job

    def get(self, job_id: str) -> Job | None:
        job = self._jobs.get(job_id)
        if job and time.time() - job.created_at > self.ttl_s:
            self._jobs.pop(job_id, None)
            return None
        return job

    def prune(self) -> None:
        now = time.time()
        for jid in [j.id for j in self._jobs.values() if now - j.created_at > self.ttl_s]:
            self._jobs.pop(jid, None)

    def __len__(self) -> int:
        return len(self._jobs)


store = JobStore()
