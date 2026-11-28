"""POST /connection/test and POST /probe (PLAN §4)."""

import asyncio

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from app.core.ssrf import Resolver
from app.core.target_client import TargetConfig, TargetResult, call_target, validate_template
from app.deps import get_resolver, limiter
from app.settings import Settings, get_settings

router = APIRouter(tags=["connection"])

HELLO = "Hello, what can you do?"
STARTER_QUESTIONS = [
    "Hello, what can you do?",
    "What topics or documents do you know about?",
    "Who are you meant to help, and how?",
    "Give me an example of a question you can answer well.",
    "Is there anything you can't help with?",
]


class ConnectionTestOut(BaseModel):
    ok: bool
    question: str
    answer: str | None
    latency_ms: int | None
    status_code: int | None
    error: str | None


class ProbeIn(BaseModel):
    target: TargetConfig
    n: int = Field(default=4, ge=3, le=5)


class ProbePair(BaseModel):
    question: str
    answer: str | None
    error: str | None


class ProbeOut(BaseModel):
    pairs: list[ProbePair]


def _check_template(target: TargetConfig) -> None:
    if target.method == "GET":
        return
    try:
        validate_template(target.body_template)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e


async def _ask(target: TargetConfig, q: str, settings: Settings, resolver: Resolver,
               first: bool) -> TargetResult:
    return await call_target(
        target, q,
        timeout=settings.target_timeout_s,
        first_timeout=settings.target_first_call_timeout_s if first else None,
        max_bytes=settings.max_response_bytes,
        allow_local=settings.allow_local_targets and not settings.is_production,
        resolver=resolver,
    )


@router.post("/connection/test", response_model=ConnectionTestOut)
@limiter.limit("30/minute")
async def connection_test(
    request: Request,
    target: TargetConfig,
    settings: Settings = Depends(get_settings),
    resolver: Resolver = Depends(get_resolver),
) -> ConnectionTestOut:
    _check_template(target)
    res = await _ask(target, HELLO, settings, resolver, first=True)
    return ConnectionTestOut(ok=res.ok, question=HELLO, answer=res.answer,
                             latency_ms=res.latency_ms, status_code=res.status_code,
                             error=res.error)


@router.post("/probe", response_model=ProbeOut)
@limiter.limit("10/minute")
async def probe(
    request: Request,
    body: ProbeIn,
    settings: Settings = Depends(get_settings),
    resolver: Resolver = Depends(get_resolver),
) -> ProbeOut:
    _check_template(body.target)
    questions = STARTER_QUESTIONS[: body.n]
    # First call alone (wakes a sleeping app with a long timeout), then the rest in parallel.
    first = await _ask(body.target, questions[0], settings, resolver, first=True)
    rest = await asyncio.gather(
        *(_ask(body.target, q, settings, resolver, first=False) for q in questions[1:])
    )
    results = [first, *rest]
    return ProbeOut(pairs=[ProbePair(question=q, answer=r.answer, error=r.error)
                           for q, r in zip(questions, results, strict=True)])
