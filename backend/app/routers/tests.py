"""POST /tests/generate — Gemini writes test cases for the user's AI (PLAN §4, §6)."""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from app.core.gemini import GeminiError, redact
from app.core.generator import (
    AppType,
    Description,
    GenerationError,
    ProbePair,
    TestCase,
    generate_tests,
)
from app.deps import LLMFactory, gemini_key, get_llm_factory, limiter
from app.settings import Settings, get_settings

router = APIRouter(prefix="/tests", tags=["tests"])


class GenerateIn(BaseModel):
    description: Description
    app_type: AppType = "chatbot"
    n: Literal[10, 25, 50] = 10
    sample_text: str | None = None
    probe: list[ProbePair] | None = Field(default=None, max_length=5)


class GenerateOut(BaseModel):
    tests: list[TestCase]
    model: str


@router.post("/generate", response_model=GenerateOut)
@limiter.limit("6/minute")
async def generate(
    request: Request,
    body: GenerateIn,
    key: str = Depends(gemini_key),
    settings: Settings = Depends(get_settings),
    factory: LLMFactory = Depends(get_llm_factory),
) -> GenerateOut:
    if body.sample_text and len(body.sample_text) > settings.max_sample_text_chars:
        raise HTTPException(
            413, f"Sample text too long (max {settings.max_sample_text_chars} chars).")
    n = min(body.n, settings.max_tests_per_run)
    try:
        tests = await generate_tests(factory(key, settings.gemini_model), body.description,
                                     body.app_type, n, body.sample_text, body.probe)
    except GeminiError as e:
        status = 401 if e.status in (400, 401, 403) else 502
        raise HTTPException(status, redact(str(e), key)) from e
    except GenerationError as e:
        raise HTTPException(502, f"Could not generate tests: {e}") from e
    return GenerateOut(tests=tests, model=settings.gemini_model)
