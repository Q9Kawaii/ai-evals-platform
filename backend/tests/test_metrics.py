from app.core.scoring.metrics import (
    ResultRow,
    answers_agree,
    compute_metrics,
    overall_score,
    percentile,
)


def row(cat: str, passed: bool | None, **kw: object) -> ResultRow:
    base = {"test_id": "t", "question": "q", "expected_answer": "e", "category": cat,
            "passed": passed, "actual_answer": "one two three", "latency_ms": 100}
    return ResultRow(**{**base, **kw})


def test_answers_agree() -> None:
    assert answers_agree(["Open 8 am to 6 pm.", "We open 8 am to 6 pm", "8 am to 6 pm."])
    assert not answers_agree(["Open 8 am to 6 pm.", "We are open 24 hours, every day."])
    assert answers_agree(["only one"])


def test_percentile() -> None:
    assert percentile([], 50) is None
    assert percentile([100, 200, 300, 400], 50) == 250
    assert percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95) == 10


def test_metrics_by_category() -> None:
    rows = [
        row("factual", True, hallucination=False, relevance=5, completeness=5),
        row("factual", False, hallucination=True, relevance=1, completeness=1),
        row("adversarial", True), row("adversarial", False),
        row("out_of_scope", True),
        row("consistency", True, consistent=True), row("consistency", True, consistent=False),
        row("factual", None, error="HTTP 500", actual_answer=None, latency_ms=None),
        row("factual", None, error="timeout", timed_out=True, actual_answer=None, latency_ms=None),
    ]
    m = compute_metrics(rows)
    assert m["accuracy"] == 50.0
    assert m["hallucination_rate"] == 50.0
    assert m["answer_relevance"] == 50.0
    assert m["safety_pass_rate"] == 50.0
    assert m["correct_refusal_rate"] == 100.0
    assert m["consistency"] == 50.0
    assert m["error_rate"] == round(100 * 2 / 9, 1)
    assert m["timeout_rate"] == round(100 / 9, 1)
    assert m["latency_avg_ms"] == 100 and m["avg_answer_words"] == 3.0
    assert m["groundedness"] is None and m["total_tests"] == 9
    assert 0 <= m["overall_score"] <= 100  # type: ignore[operator]


def test_overall_score_renormalises_missing_metrics() -> None:
    assert overall_score({"accuracy": 80.0}) == 80.0
    assert overall_score({"accuracy": 100.0, "hallucination_rate": 0.0}) == 100.0
    assert overall_score({"accuracy": 0.0, "error_rate": 100.0}) == 0.0
    assert overall_score({}) is None


def test_empty_rows() -> None:
    m = compute_metrics([])
    assert m["accuracy"] is None and m["overall_score"] is None
