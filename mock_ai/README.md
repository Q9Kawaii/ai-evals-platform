# mock_ai — PedalPal (fake target AI)

A tiny FastAPI "AI" for local dev and tests. Answers questions about a fictional bike-rental shop
with deliberate flaws (wrong fact, hallucination, inconsistency, weak refusals, obeys prompt
injection, slow + random errors). See the docstring in `app.py`.

```
pip install -r requirements.txt
uvicorn app:app --port 9000
```
Connect from EvalLens with URL `http://localhost:9000/ask`, body `{"question": "{{question}}"}`,
response path `answer`, and `ALLOW_LOCAL_TARGETS=true` in `backend/.env`.
Env: `MOCK_ERROR_RATE` (default 0.05), `MOCK_SLOW_MS` (default 1500).
