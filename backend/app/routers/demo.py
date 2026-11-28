"""GET /demo — the seeded, pre-recorded run shown without sign-in or a key (PLAN §2)."""

import json
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, HTTPException

from app.routers.runs import RunOut

router = APIRouter(tags=["demo"])
DEMO_FILE = Path(__file__).resolve().parents[1] / "demo" / "demo_run.json"


@lru_cache
def load_demo() -> RunOut:
    return RunOut.model_validate(json.loads(DEMO_FILE.read_text(encoding="utf-8")))


@router.get("/demo", response_model=RunOut)
async def demo() -> RunOut:
    if not DEMO_FILE.exists():
        raise HTTPException(404, "No demo run recorded yet.")
    return load_demo()
