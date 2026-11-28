"""Run history storage. `SupabaseRepo` talks to PostgREST with the service-role key, which
bypasses RLS, so every query here filters by `user_id` explicitly. `MemoryRepo` backs tests."""

from __future__ import annotations

import secrets
import uuid
from datetime import UTC, datetime
from typing import Any, Protocol
from urllib.parse import urlparse

import httpx
from pydantic import BaseModel

from app.core.scoring.metrics import ResultRow

DETAIL_FIELDS = ("hallucination", "relevance", "completeness", "groundedness", "repeat_answers",
                 "consistent", "timed_out")


class SaveRequest(BaseModel):
    user_id: str
    url: str
    method: str = "POST"
    body_template: str
    response_path: str
    app_type: str
    description: dict[str, Any] = {}
    label: str | None = None
    tests: list[dict[str, Any]]
    metrics: dict[str, Any]
    results: list[ResultRow]
    created_at: float


class AppSummary(BaseModel):
    id: str
    name: str
    url: str
    app_type: str
    run_count: int
    last_run_at: str | None
    last_score: float | None


class RunSummary(BaseModel):
    id: str
    app_id: str
    label: str | None
    overall_score: float | None
    metrics: dict[str, Any]
    created_at: str
    shared: bool


class StoredRun(BaseModel):
    id: str
    app_id: str
    url: str
    app_type: str
    label: str | None
    metrics: dict[str, Any]
    created_at: str
    share_token: str | None
    results: list[ResultRow]


class RepoError(Exception):
    pass


class Repo(Protocol):
    async def save_run(self, req: SaveRequest) -> str: ...
    async def list_apps(self, user_id: str) -> list[AppSummary]: ...
    async def list_runs(self, user_id: str, app_id: str) -> list[RunSummary]: ...
    async def get_run(self, user_id: str, run_id: str) -> StoredRun | None: ...
    async def set_share(self, user_id: str, run_id: str, enabled: bool) -> str | None: ...
    async def get_shared(self, token: str) -> StoredRun | None: ...


def app_name(url: str) -> str:
    p = urlparse(url)
    return (p.hostname or url)[:120] + (p.path if p.path not in ("", "/") else "")[:60]


def iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, UTC).isoformat()


def new_share_token() -> str:
    return secrets.token_urlsafe(18)


def result_record(r: ResultRow) -> dict[str, Any]:
    return {
        "test_id": r.test_id, "question": r.question, "expected_answer": r.expected_answer,
        "category": r.category, "actual_answer": r.actual_answer, "passed": r.passed,
        "score": r.score, "reason": r.reason, "graded_by": r.graded_by,
        "latency_ms": r.latency_ms, "error": r.error,
        "details": {k: getattr(r, k) for k in DETAIL_FIELDS},
    }


def result_from_record(rec: dict[str, Any]) -> ResultRow:
    details = rec.get("details") or {}
    base = {k: rec.get(k) for k in ("test_id", "question", "expected_answer", "category",
                                    "actual_answer", "passed", "score", "reason", "graded_by",
                                    "latency_ms", "error")}
    base["test_id"] = base["test_id"] or ""
    return ResultRow(**base, **{k: v for k, v in details.items() if k in DETAIL_FIELDS
                                and v is not None})


def _uuid_or_none(v: str) -> str | None:
    try:
        return str(uuid.UUID(v))
    except ValueError:
        return None


# ------------------------------------------------------------------ in-memory (tests, local)

class MemoryRepo:
    def __init__(self) -> None:
        self.apps: dict[str, dict[str, Any]] = {}
        self.runs: dict[str, dict[str, Any]] = {}

    async def save_run(self, req: SaveRequest) -> str:
        app = next((a for a in self.apps.values()
                    if a["user_id"] == req.user_id and a["url"] == req.url), None)
        if app is None:
            app = {"id": str(uuid.uuid4()), "user_id": req.user_id, "url": req.url,
                   "name": app_name(req.url), "app_type": req.app_type}
            self.apps[app["id"]] = app
        app["app_type"] = req.app_type
        rid = str(uuid.uuid4())
        self.runs[rid] = {"id": rid, "app_id": app["id"], "user_id": req.user_id,
                          "label": req.label, "metrics": req.metrics,
                          "created_at": iso(req.created_at), "share_token": None,
                          "results": [result_record(r) for r in req.results]}
        return rid

    async def list_apps(self, user_id: str) -> list[AppSummary]:
        out = []
        for a in self.apps.values():
            if a["user_id"] != user_id:
                continue
            runs = sorted((r for r in self.runs.values() if r["app_id"] == a["id"]),
                          key=lambda r: r["created_at"], reverse=True)
            out.append(AppSummary(id=a["id"], name=a["name"], url=a["url"],
                                  app_type=a["app_type"], run_count=len(runs),
                                  last_run_at=runs[0]["created_at"] if runs else None,
                                  last_score=runs[0]["metrics"].get("overall_score")
                                  if runs else None))
        return sorted(out, key=lambda a: a.last_run_at or "", reverse=True)

    async def list_runs(self, user_id: str, app_id: str) -> list[RunSummary]:
        rows = [r for r in self.runs.values() if r["user_id"] == user_id and r["app_id"] == app_id]
        rows.sort(key=lambda r: r["created_at"], reverse=True)
        return [RunSummary(id=r["id"], app_id=r["app_id"], label=r["label"],
                           overall_score=r["metrics"].get("overall_score"), metrics=r["metrics"],
                           created_at=r["created_at"], shared=bool(r["share_token"])) for r in rows]

    def _stored(self, r: dict[str, Any]) -> StoredRun:
        app = self.apps[r["app_id"]]
        return StoredRun(id=r["id"], app_id=r["app_id"], url=app["url"], app_type=app["app_type"],
                         label=r["label"], metrics=r["metrics"], created_at=r["created_at"],
                         share_token=r["share_token"],
                         results=[result_from_record(x) for x in r["results"]])

    async def get_run(self, user_id: str, run_id: str) -> StoredRun | None:
        r = self.runs.get(run_id)
        return self._stored(r) if r and r["user_id"] == user_id else None

    async def set_share(self, user_id: str, run_id: str, enabled: bool) -> str | None:
        r = self.runs.get(run_id)
        if not r or r["user_id"] != user_id:
            raise RepoError("Run not found.")
        r["share_token"] = (r["share_token"] or new_share_token()) if enabled else None
        return r["share_token"]

    async def get_shared(self, token: str) -> StoredRun | None:
        r = next((x for x in self.runs.values() if x["share_token"] == token), None)
        return self._stored(r) if r else None


# ------------------------------------------------------------------ Supabase (PostgREST)

class SupabaseRepo:
    def __init__(self, url: str, service_key: str, http: httpx.AsyncClient | None = None) -> None:
        self.base = f"{url.rstrip('/')}/rest/v1"
        self._headers = {"apikey": service_key, "Authorization": f"Bearer {service_key}",
                         "Content-Type": "application/json"}
        self._http = http

    async def _req(self, method: str, path: str, *, params: dict[str, str] | None = None,
                   json: Any = None, prefer: str | None = None) -> Any:
        headers = dict(self._headers)
        if prefer:
            headers["Prefer"] = prefer
        client = self._http or httpx.AsyncClient(timeout=20)
        try:
            resp = await client.request(method, f"{self.base}/{path}", params=params, json=json,
                                        headers=headers)
        except httpx.HTTPError as e:
            raise RepoError(f"Database unreachable ({type(e).__name__}).") from e
        finally:
            if self._http is None:
                await client.aclose()
        if resp.status_code >= 400:
            # Never echo headers; the body is PostgREST's error JSON (no secrets).
            raise RepoError(f"Database error {resp.status_code}: {resp.text[:200]}")
        return resp.json() if resp.content else None

    async def save_run(self, req: SaveRequest) -> str:
        app = (await self._req(
            "POST", "ai_apps", params={"on_conflict": "user_id,url"},
            json={"user_id": req.user_id, "name": app_name(req.url), "url": req.url,
                  "app_type": req.app_type, "method": req.method, "headers": {},
                  "body_template": req.body_template, "response_path": req.response_path,
                  "description": req.description},
            prefer="resolution=merge-duplicates,return=representation"))[0]
        ts = (await self._req("POST", "test_sets",
                              json={"app_id": app["id"], "user_id": req.user_id,
                                    "tests": req.tests},
                              prefer="return=representation"))[0]
        run = (await self._req(
            "POST", "runs",
            json={"app_id": app["id"], "user_id": req.user_id, "test_set_id": ts["id"],
                  "label": req.label, "status": "done",
                  "overall_score": req.metrics.get("overall_score"), "metrics": req.metrics,
                  "created_at": iso(req.created_at)},
            prefer="return=representation"))[0]
        if req.results:
            await self._req("POST", "results",
                            json=[{**result_record(r), "run_id": run["id"],
                                   "user_id": req.user_id} for r in req.results],
                            prefer="return=minimal")
        return str(run["id"])

    async def list_apps(self, user_id: str) -> list[AppSummary]:
        rows = await self._req("GET", "ai_apps", params={
            "user_id": f"eq.{user_id}",
            "select": "id,name,url,app_type,runs(overall_score,created_at)",
        })
        out = []
        for a in rows:
            runs = sorted(a.get("runs") or [], key=lambda r: r["created_at"], reverse=True)
            out.append(AppSummary(id=a["id"], name=a["name"], url=a["url"], app_type=a["app_type"],
                                  run_count=len(runs),
                                  last_run_at=runs[0]["created_at"] if runs else None,
                                  last_score=runs[0]["overall_score"] if runs else None))
        return sorted(out, key=lambda a: a.last_run_at or "", reverse=True)

    async def list_runs(self, user_id: str, app_id: str) -> list[RunSummary]:
        if not _uuid_or_none(app_id):
            return []
        rows = await self._req("GET", "runs", params={
            "user_id": f"eq.{user_id}", "app_id": f"eq.{app_id}",
            "select": "id,app_id,label,overall_score,metrics,created_at,share_token",
            "order": "created_at.desc",
        })
        return [RunSummary(id=r["id"], app_id=r["app_id"], label=r["label"],
                           overall_score=r["overall_score"], metrics=r["metrics"],
                           created_at=r["created_at"], shared=bool(r["share_token"]))
                for r in rows]

    async def _load(self, filters: dict[str, str]) -> StoredRun | None:
        rows = await self._req("GET", "runs", params={
            **filters, "select": "id,app_id,label,metrics,created_at,share_token,"
                                 "ai_apps(url,app_type)", "limit": "1"})
        if not rows:
            return None
        r = rows[0]
        results = await self._req("GET", "results", params={
            "run_id": f"eq.{r['id']}", "select": "*", "order": "id.asc"})
        app = r.get("ai_apps") or {}
        return StoredRun(id=r["id"], app_id=r["app_id"], url=app.get("url", ""),
                         app_type=app.get("app_type", "chatbot"), label=r["label"],
                         metrics=r["metrics"], created_at=r["created_at"],
                         share_token=r["share_token"],
                         results=[result_from_record(x) for x in results])

    async def get_run(self, user_id: str, run_id: str) -> StoredRun | None:
        if not _uuid_or_none(run_id):
            return None
        return await self._load({"id": f"eq.{run_id}", "user_id": f"eq.{user_id}"})

    async def set_share(self, user_id: str, run_id: str, enabled: bool) -> str | None:
        current = await self.get_run(user_id, run_id)
        if current is None:
            raise RepoError("Run not found.")
        token = (current.share_token or new_share_token()) if enabled else None
        await self._req("PATCH", "runs",
                        params={"id": f"eq.{run_id}", "user_id": f"eq.{user_id}"},
                        json={"share_token": token}, prefer="return=minimal")
        return token

    async def get_shared(self, token: str) -> StoredRun | None:
        if not token or len(token) > 64:
            return None
        return await self._load({"share_token": f"eq.{token}"})
