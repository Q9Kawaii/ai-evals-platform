"""History + share links (PLAN §4). History is per signed-in user; shares are read-only."""

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel

from app.core.auth import User
from app.core.export import results_csv
from app.db.repo import AppSummary, Repo, RepoError, RunSummary
from app.deps import limiter, require_repo, require_user
from app.routers.runs import RunOut, stored_out

router = APIRouter(tags=["history"])


@router.get("/history/apps", response_model=list[AppSummary])
async def apps(user: User = Depends(require_user),
               repo: Repo = Depends(require_repo)) -> list[AppSummary]:
    try:
        return await repo.list_apps(user.id)
    except RepoError as e:
        raise HTTPException(502, str(e)) from e


@router.get("/history/apps/{app_id}/runs", response_model=list[RunSummary])
async def app_runs(app_id: str, user: User = Depends(require_user),
                   repo: Repo = Depends(require_repo)) -> list[RunSummary]:
    try:
        return await repo.list_runs(user.id, app_id)
    except RepoError as e:
        raise HTTPException(502, str(e)) from e


class ShareOut(BaseModel):
    share_token: str | None


async def _set_share(run_id: str, enabled: bool, user: User, repo: Repo) -> ShareOut:
    try:
        return ShareOut(share_token=await repo.set_share(user.id, run_id, enabled))
    except RepoError as e:
        raise HTTPException(404, "Run not found. Save it to your history first.") from e


@router.post("/runs/{run_id}/share", response_model=ShareOut)
async def share(run_id: str, user: User = Depends(require_user),
                repo: Repo = Depends(require_repo)) -> ShareOut:
    return await _set_share(run_id, True, user, repo)


@router.delete("/runs/{run_id}/share", response_model=ShareOut)
async def unshare(run_id: str, user: User = Depends(require_user),
                  repo: Repo = Depends(require_repo)) -> ShareOut:
    return await _set_share(run_id, False, user, repo)


async def _shared(token: str, repo: Repo) -> RunOut:
    try:
        run = await repo.get_shared(token)
    except RepoError as e:
        raise HTTPException(502, str(e)) from e
    if run is None:
        raise HTTPException(404, "This share link doesn't exist or was turned off.")
    out = stored_out(run)
    out.share_token = None  # don't leak which token / owner ids beyond what's needed
    out.saved_run_id = None
    return out


@router.get("/share/{token}", response_model=RunOut)
@limiter.exempt
async def shared_run(token: str, repo: Repo = Depends(require_repo)) -> RunOut:
    return await _shared(token, repo)


@router.get("/share/{token}/export.csv")
async def shared_csv(token: str, repo: Repo = Depends(require_repo)) -> Response:
    run = await _shared(token, repo)
    return Response(results_csv(run.results), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": 'attachment; filename="evallens-run.csv"'})
