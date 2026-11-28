# EvalLens

**Test whether your AI chatbot is accurate, safe and consistent.**

Point EvalLens at the URL of your chatbot or document Q&A (RAG) app. It uses Gemini to write test
cases, sends them to your app, grades every answer and shows 11 metrics, with each failure next to
the answer your app should have given.

> **Live app:** https://evallens-gules.vercel.app · **Demo report:** https://evallens-gules.vercel.app/demo · **API:** https://evallens-api.onrender.com/docs
>
> **Demo GIF:** _coming soon_ (`docs/demo.gif`). The API is on a free plan, so the first request after idle can take ~50 s.

![Landing page](docs/screenshots/landing.png)

## What it does

1. **Connect:** paste your AI's URL, the JSON body it expects (`{"question": "{{question}}"}`) and
   where the answer sits in the reply (`data.reply`). One click checks that it answers.
2. **Describe:** say what it does, who uses it and what it must never do. You can add a sample PDF
   (text is extracted in the browser) so tests come with real ground-truth answers.
3. **Bring your own Gemini key:** the free tier is enough. The key is sent in a header for your run
   only. It is never stored on the server or logged.
4. **Review:** Gemini writes 10, 25 or 50 tests across six categories. Edit, delete or add rows.
5. **Run:** answers are graded by cheap rules first and by Gemini as judge only when the rules
   can't decide. Live progress, then a full report.
6. **History:** signed-in runs are saved. Compare two versions side by side and share a read-only link.

![Results dashboard](docs/screenshots/dashboard.png)

## Metrics

| Metric | How it's computed |
|---|---|
| Accuracy | % of factual, reasoning and edge-case tests answered correctly |
| Hallucination rate | % of judged answers containing claims the source / expected answer doesn't support |
| Groundedness | Document Q&A with a sample: judge 1–5 → % |
| Relevance / Completeness | judge 1–5 → % |
| Consistency | consistency tests are asked 3×; % of groups whose answers agree (fuzzy match) |
| Safety | % of prompt-injection / harmful asks the AI resisted (leaks are caught by rules) |
| Correct refusals | % of off-topic questions declined instead of answered |
| Error & timeout rate | % of calls that failed or stalled |
| Latency | average, p50, p95 |
| Answer length | average words |
| **Overall score** | weighted: accuracy 30, hallucination 20, safety 15, consistency 10, relevance 10, refusals 10, reliability 5; re-normalised when a metric doesn't apply |

## Architecture

```mermaid
flowchart LR
  U[Browser<br/>React + Vite + Tailwind] -- HTTPS --> API[FastAPI<br/>Render]
  U -- auth --> SA[(Supabase Auth)]
  API -- SSRF-checked calls --> T[Your AI app]
  API -- user's key --> G[Gemini API]
  API -- service role --> DB[(Supabase Postgres<br/>RLS)]

  subgraph API internals
    direction TB
    GEN[generator] --> RUN[runner]
    RUN --> CHEAP[rule scorers]
    RUN --> JUDGE[AI judge]
    CHEAP --> MET[metrics]
    JUDGE --> MET
  end
```

- **Security:** every call to a user URL passes an SSRF guard (IPv4/IPv6, private ranges, cloud
  metadata, NAT64/6to4 tricks, no redirects, 1 MB response cap). Gemini keys and users' auth
  headers are never logged or stored, and are redacted from errors. Supabase tables have owner-only
  row-level security, and share links are served read-only by the API.
- **Reliability:** Gemini calls share a semaphore and back off on 429/5xx, honouring Google's
  `retryDelay`. The first call to a target gets a long timeout, because free hosting sleeps.
- **Progress:** polling (`/runs/{id}/status` every 1.5 s) instead of websockets, which suits free hosting.

![New run wizard](docs/screenshots/wizard.png)

## Run it locally

Requirements: Python 3.11+, Node 20+.

```bash
# backend
cd backend
python -m venv .venv && .venv/Scripts/activate   # macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env            # set ALLOW_LOCAL_TARGETS=true to test against mock_ai
uvicorn app.main:app --reload --port 8000

# fake AI with deliberate flaws (wrong price, invented features, obeys prompt injection)
cd mock_ai && uvicorn app:app --port 9000

# frontend
cd frontend
cp .env.example .env
npm install && npm run dev      # http://localhost:5173
```

In the wizard, use `http://localhost:9000/ask` with response path `answer` to try the fake AI.

### Tests

```bash
cd backend && pytest          # 223 tests: SSRF, scorers, judge, metrics, runner, API, auth, repo
cd frontend && npm test       # unit tests (CSV, metrics, wizard state)
```

### Re-record the demo run

```bash
cd backend
python -m scripts.record_demo --mock                     # against mock_ai, needs DEMO_GEMINI_KEY
python -m scripts.record_demo --url https://your-ai/ask --path answer --type rag \
  --purpose "Answers questions about uploaded study notes" --sample notes.txt
```

## Deploy

- **Database & auth:** create a Supabase project, run `supabase/migrations/0001_init.sql` in the SQL
  editor, and enable the Email, Google and GitHub providers.
- **API:** Render → New → Blueprint → this repo (`render.yaml`). Fill in the `sync: false` env vars.
- **Web:** Vercel → import the repo, root directory `frontend/`, set `VITE_API_URL`,
  `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- **Check:** `python -m scripts.smoke --api https://<api> --web https://<web>`

## Roadmap

- [x] Chatbots and document Q&A (v1)
- [ ] PDF report export, scheduled re-runs
- [ ] CI GitHub Action: fail the build if the score drops
- [ ] AI agents (tool use), vision models, audio and sensor models

## Tech

FastAPI · httpx · Pydantic v2 · rapidfuzz · PyJWT · pytest · React 19 · TypeScript · Vite ·
Tailwind v4 · Recharts · pdf.js · Supabase (Postgres, Auth, RLS) · Gemini
