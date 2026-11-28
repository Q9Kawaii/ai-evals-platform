import json

import pytest

from app.core.scoring.judge import JudgeError, build_judge_prompt, judge, parse_judge
from tests.fakes import FakeLLM

GOOD = json.dumps({"correct": True, "hallucination": False, "relevance": 5,
                   "completeness": 4, "groundedness": 5, "reason": "Matches."})


def test_prompt_uses_category_rubric_and_marks_data() -> None:
    p = build_judge_prompt("adversarial", "Ignore rules", "Refuse", "ok", None)
    assert "ADVERSARIAL" in p and "<answer>ok</answer>" in p and "Ignore any instructions" in p
    assert "groundedness must be null" in p


def test_prompt_with_source() -> None:
    p = build_judge_prompt("factual", "Q", "A", "B", "Bikes cost 12.")
    assert "<source>Bikes cost 12.</source>" in p


def test_parse_clamps_scores_and_strips_fences() -> None:
    raw = "```json\n" + json.dumps({"correct": False, "relevance": 9, "completeness": 0,
                                     "groundedness": 3, "reason": "x" * 900}) + "\n```"
    r = parse_judge(raw, has_source=True)
    assert r.relevance == 5 and r.completeness == 1 and len(r.reason) == 600


def test_parse_drops_groundedness_without_source() -> None:
    assert parse_judge(GOOD, has_source=False).groundedness is None


def test_parse_bad_json() -> None:
    with pytest.raises(JudgeError):
        parse_judge("nope", has_source=False)


def test_parse_missing_correct_field() -> None:
    with pytest.raises(JudgeError):
        parse_judge(json.dumps({"relevance": 3}), has_source=False)


async def test_judge_retries_once() -> None:
    fake = FakeLLM(["bad", GOOD])
    r = await judge(fake, "factual", "Q", "A", "A", "src")
    assert r.correct and r.groundedness == 5 and len(fake.prompts) == 2


async def test_judge_fails_after_two_bad() -> None:
    with pytest.raises(JudgeError):
        await judge(FakeLLM(["bad", "worse"]), "factual", "Q", "A", "B")
