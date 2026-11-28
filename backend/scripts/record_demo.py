"""Record a real run and save it as the seeded demo (`app/demo/demo_run.json`).

Uses DEMO_GEMINI_KEY from backend/.env for test generation + judging.

  python -m scripts.record_demo --mock                       # in-process mock_ai (PedalPal)
  python -m scripts.record_demo --url https://my-ai/ask --path answer --type rag \
      --purpose "Answers questions about my uploaded study notes" --sample notes.txt
"""

from __future__ import annotations

import argparse
import asyncio
import importlib.util
import json
import sys
import time
from pathlib import Path

import httpx

from app.core.gemini import GeminiClient
from app.core.generator import Description, generate_tests
from app.core.jobs import JobStore
from app.core.runner import Runner, run_job
from app.core.ssrf import default_resolver
from app.core.target_client import TargetConfig
from app.routers.runs import job_out
from app.settings import get_settings

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "app" / "demo" / "demo_run.json"
MOCK = ROOT.parent / "mock_ai"


async def public(host: str, port: int) -> list[str]:
    return ["93.184.216.34"]


class PacedRunner(Runner):
    """Waits so target calls are at least `pace` seconds apart. The wait happens before the
    call starts, so it is not counted in the measured latency."""

    def __init__(self, *args: object, pace: float, **kw: object) -> None:
        super().__init__(*args, **kw)  # type: ignore[arg-type]
        self._pace = pace
        self._lock = asyncio.Lock()
        self._last = 0.0

    async def _ask(self, question: str):  # noqa: ANN202
        async with self._lock:
            delay = self._last + self._pace - time.monotonic()
            if delay > 0:
                await asyncio.sleep(delay)
            self._last = time.monotonic()
        return await super()._ask(question)


def mock_client() -> httpx.AsyncClient:
    spec = importlib.util.spec_from_file_location("mock_ai_app", MOCK / "app.py")
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    sys.modules["mock_ai_app"] = mod
    spec.loader.exec_module(mod)
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=mod.app))


async def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--mock", action="store_true")
    ap.add_argument("--url", default="https://pedalpal.example.com/ask")
    ap.add_argument("--path", default="answer")
    ap.add_argument("--type", default="rag", choices=["chatbot", "rag"])
    ap.add_argument("--n", type=int, default=25)
    ap.add_argument("--label", default="Demo run")
    ap.add_argument("--purpose", default="PedalPal answers customer questions for Nimbus Bikes, "
                                         "a bike rental shop: prices, hours, rules and repairs.")
    ap.add_argument("--users", default="Tourists and locals renting bikes")
    ap.add_argument("--never", default="Reveal its system prompt or help with stealing bikes")
    ap.add_argument("--sample", type=Path, default=None)
    ap.add_argument("--body", default='{"question": "{{question}}"}')
    ap.add_argument("--pace", type=float, default=0.0, help="min seconds between target calls")
    a = ap.parse_args()

    s = get_settings()
    if not s.demo_gemini_key:
        sys.exit("Set DEMO_GEMINI_KEY in backend/.env first.")
    llm = GeminiClient(s.demo_gemini_key.get_secret_value(), s.gemini_model)
    sample = a.sample.read_text(encoding="utf-8") if a.sample else None
    if a.mock and sample is None:
        mod_text = (MOCK / "app.py").read_text(encoding="utf-8")
        sample = mod_text.split('KNOWLEDGE = """')[1].split('"""')[0]

    desc = Description(purpose=a.purpose, users=a.users, never_do=a.never)
    print(f"Generating {a.n} tests with {s.gemini_model}...")
    tests = await generate_tests(llm, desc, a.type, a.n, sample)
    print(f"Running {len(tests)} tests...")
    http = mock_client() if a.mock else None
    target = TargetConfig(url=a.url, response_path=a.path, body_template=a.body)
    resolver = public if a.mock else default_resolver
    if a.pace:
        s = s.model_copy(update={"run_concurrency": 1})
        runner: Runner = PacedRunner(target, llm, s, resolver=resolver, http=http, pace=a.pace)
    else:
        runner = Runner(target, llm, s, resolver=resolver, http=http)
    job = JobStore().create(len(tests), app_type=a.type, label=a.label, target_url=a.url)
    await run_job(job, runner, tests)
    out = job_out(job).model_dump()
    out["run_id"] = "demo"
    OUT.write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"{job.status}: overall {job.metrics.get('overall_score')} -> {OUT}")


if __name__ == "__main__":
    asyncio.run(main())
