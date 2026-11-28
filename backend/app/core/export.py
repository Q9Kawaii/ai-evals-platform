"""CSV export of run results, safe to open in spreadsheets."""

import csv
import io

from app.core.scoring.metrics import ResultRow

COLUMNS = ["test_id", "category", "question", "expected_answer", "actual_answer", "passed",
           "graded_by", "reason", "hallucination", "relevance", "completeness", "groundedness",
           "consistent", "latency_ms", "error"]
_FORMULA = ("=", "+", "-", "@", "\t", "\r")


def _cell(v: object) -> str:
    if v is None:
        return ""
    s = str(v)
    return f"'{s}" if s.startswith(_FORMULA) else s  # no formula injection


def results_csv(rows: list[ResultRow]) -> str:
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\r\n")
    w.writerow(COLUMNS)
    for r in rows:
        w.writerow([_cell(getattr(r, c)) for c in COLUMNS])
    return buf.getvalue()
