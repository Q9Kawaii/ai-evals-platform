"""Fake LLM client for tests: returns queued replies or raises queued errors."""

from app.core.gemini import GeminiError


class FakeLLM:
    def __init__(self, replies: list[str | GeminiError] | None = None) -> None:
        self.replies = list(replies or [])
        self.prompts: list[str] = []

    async def generate(self, prompt: str, *, json_mode: bool = False,
                       temperature: float = 0.4) -> str:
        self.prompts.append(prompt)
        r = self.replies.pop(0) if self.replies else "ok"
        if isinstance(r, GeminiError):
            raise r
        return r
