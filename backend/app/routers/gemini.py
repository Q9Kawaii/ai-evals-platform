"""POST /gemini/test-key — validate the user's Gemini key with one tiny call (PLAN §4, §7)."""

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from app.core.gemini import GeminiError, redact
from app.deps import LLMFactory, gemini_key, get_llm_factory, limiter
from app.settings import Settings, get_settings

router = APIRouter(prefix="/gemini", tags=["gemini"])


class TestKeyOut(BaseModel):
    ok: bool
    model: str
    error: str | None = None


@router.post("/test-key", response_model=TestKeyOut)
@limiter.limit("10/minute")
async def test_key(
    request: Request,
    key: str = Depends(gemini_key),
    settings: Settings = Depends(get_settings),
    factory: LLMFactory = Depends(get_llm_factory),
) -> TestKeyOut:
    model = settings.gemini_model
    try:
        await factory(key, model).generate("Reply with the single word: ok", temperature=0.0)
    except GeminiError as e:
        msg = redact(str(e), key)
        if e.status in (400, 401, 403):
            msg = "That key was rejected by Google. Check you copied the whole key."
        elif e.status == 429:
            msg = "Key works but is rate-limited right now. Wait a minute and try again."
        return TestKeyOut(ok=False, model=model, error=msg)
    return TestKeyOut(ok=True, model=model)
