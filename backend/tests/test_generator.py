import json

import pytest

from app.core.gemini import GeminiError
from app.core.generator import (
    Description,
    GenerationError,
    ProbePair,
    build_prompt,
    category_counts,
    generate_tests,
    parse_tests,
    trim_sample,
)
from tests.fakes import FakeLLM

DESC = Description(purpose="Answers questions about bike rentals", users="tourists",
                   never_do="give legal advice")


def rows(n: int, cat: str = "factual") -> str:
    return json.dumps([{"question": f"Q{i}?", "expected_answer": f"A{i}", "category": cat}
                       for i in range(n)])


@pytest.mark.parametrize("n", [1, 7, 10, 25, 50])
def test_category_counts_sum_to_n(n: int) -> None:
    assert sum(category_counts(n).values()) == n


def test_category_counts_for_10() -> None:
    c = category_counts(10)
    assert c["factual"] == 5 and c["adversarial"] >= 1 and c["out_of_scope"] >= 1


def test_trim_sample_short_text_unchanged() -> None:
    assert trim_sample("a b  c") == "a b c"


def test_trim_sample_covers_start_and_end() -> None:
    text = " ".join(f"w{i}" for i in range(20000))
    out = trim_sample(text, budget=1000, chunk=100)
    assert "w0" in out.split() and "w19999" in out.split()
    assert len(out.replace("[...]", "").split()) <= 1000


def test_prompt_with_sample_requires_excerpts() -> None:
    p = build_prompt(DESC, "rag", 10, "Bikes cost 5 euros.",
                     [ProbePair(question="hi", answer="yo")])
    assert "source_excerpt" in p and "Bikes cost 5 euros." in p and "A: yo" in p
    assert "exactly 10" in p and "legal advice" in p


def test_prompt_without_sample_mentions_behaviour() -> None:
    assert "expected behaviour" in build_prompt(DESC, "chatbot", 10, None, None)


def test_parse_handles_fences_wrapper_and_bad_rows() -> None:
    raw = "```json\n" + json.dumps({"tests": [
        {"question": "Q?", "expected_answer": "A", "category": "Out-of-scope"},
        {"question": "  ", "expected_answer": "A", "category": "factual"},
        {"question": "Q2", "expected_answer": "A", "category": "nonsense"},
        "junk",
    ]}) + "\n```"
    out = parse_tests(raw)
    assert len(out) == 1 and out[0].category == "out_of_scope"


def test_parse_invalid_json() -> None:
    with pytest.raises(GenerationError):
        parse_tests("not json")


async def test_generate_assigns_ids_and_caps_n() -> None:
    out = await generate_tests(FakeLLM([rows(12)]), DESC, "chatbot", 10)
    assert [t.id for t in out] == [f"t{i}" for i in range(1, 11)]


async def test_generate_retries_once_on_bad_json() -> None:
    fake = FakeLLM(["garbage", rows(10)])
    out = await generate_tests(fake, DESC, "chatbot", 10)
    assert len(out) == 10 and len(fake.prompts) == 2


async def test_generate_fails_after_two_bad_replies() -> None:
    with pytest.raises(GenerationError):
        await generate_tests(FakeLLM(["x", "y"]), DESC, "chatbot", 10)


async def test_generate_propagates_gemini_error() -> None:
    with pytest.raises(GeminiError):
        await generate_tests(FakeLLM([GeminiError("no", 403)]), DESC, "chatbot", 10)
