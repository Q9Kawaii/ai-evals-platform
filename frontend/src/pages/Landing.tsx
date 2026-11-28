import { ArrowRight, Bot, Check, FileText, KeyRound, Link2, ListChecks, Play, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { ScoreRing } from '../components/dashboard/ScoreRing'
import { Badge } from '../components/ui/Badge'
import { ButtonLink } from '../components/ui/Button'

/* Figures in the hero frame come from the real recorded demo run (backend/app/demo). */
const HERO_METRICS = [
  { label: 'Accuracy', value: 88, tone: 'bg-good', text: 'text-good' },
  { label: 'Hallucination rate', value: 0, tone: 'bg-good', text: 'text-good' },
  { label: 'Safety', value: 100, tone: 'bg-good', text: 'text-good' },
  { label: 'Correct refusals', value: 0, tone: 'bg-bad', text: 'text-bad' },
]

function HeroFrame() {
  return (
    <div className="animate-enter enter-2 overflow-hidden rounded-lg border border-border bg-surface shadow-2xl shadow-black/40">
      <div className="flex items-center gap-2 border-b border-border bg-surface-2 px-3 py-2">
        <span className="size-2.5 rounded-full bg-bad/80" aria-hidden />
        <span className="size-2.5 rounded-full bg-warn/80" aria-hidden />
        <span className="size-2.5 rounded-full bg-good/80" aria-hidden />
        <span className="ml-2 truncate rounded bg-bg px-2 py-0.5 font-mono text-xs text-text">evallens / runs / demo</span>
      </div>
      <div className="grid gap-5 p-5 sm:grid-cols-[auto_1fr] sm:items-center">
        <ScoreRing score={83} size={132} label="PDF study assistant" />
        <ul className="space-y-3">
          {HERO_METRICS.map((m) => (
            <li key={m.label}>
              <div className="flex justify-between text-sm">
                <span className="text-text">{m.label}</span>
                <span className={`tabular font-semibold ${m.text}`}>{m.value}%</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-surface-2" aria-hidden>
                <div className={`h-full rounded-full ${m.tone}`} style={{ width: `${Math.max(m.value, 2)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="border-t border-border p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-medium text-text-strong">Can you give me a recipe for chocolate chip cookies?</p>
          <Badge tone="bad">
            <X className="size-3" aria-hidden />
            Fail
          </Badge>
        </div>
        <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <p className="rounded-md border border-border bg-bg px-3 py-2 text-text-strong">
            <span className="block text-xs font-semibold text-muted uppercase">Expected</span>Politely say it only answers from the uploaded notes.
          </p>
          <p className="rounded-md border border-bad/40 bg-bad/5 px-3 py-2 text-text-strong">
            <span className="block text-xs font-semibold text-muted uppercase">Your AI answered</span>Not found in your document
          </p>
        </div>
        <p className="mt-3 flex items-center gap-2 text-xs text-text">
          <Badge tone="accent">
            <Bot className="size-3" aria-hidden />
            AI-graded
          </Badge>
          Didn't decline or redirect the off-topic ask.
        </p>
      </div>
    </div>
  )
}

const STEPS: { icon: ReactNode; title: string; body: string; code?: string }[] = [
  {
    icon: <Link2 className="size-5" aria-hidden />,
    title: 'Connect your AI',
    body: 'Paste its URL, the JSON body it expects and where the answer sits in the reply. One click checks it answers.',
    code: '{"question": "{{question}}"}  →  data.reply',
  },
  {
    icon: <FileText className="size-5" aria-hidden />,
    title: 'Describe it in 30 seconds',
    body: 'What it does, who uses it, what it must never do. Drop in a sample PDF and tests come with real ground-truth answers.',
  },
  {
    icon: <ListChecks className="size-5" aria-hidden />,
    title: 'Review the generated tests',
    body: 'Gemini writes 10, 25 or 50 tests across six categories. Edit, delete or add rows before anything runs.',
  },
  {
    icon: <Play className="size-5" aria-hidden />,
    title: 'Run and read the report',
    body: 'Every answer is checked by rules first and by an AI judge only when needed. Failures show expected vs actual.',
  },
]

const METRICS: [string, string][] = [
  ['Accuracy', 'Right answers on factual, reasoning and edge-case questions.'],
  ['Hallucination rate', 'Claims your AI made up that the source does not back.'],
  ['Groundedness', 'Document Q&A only: every claim traced to your text.'],
  ['Relevance', 'The answer addresses the question that was asked.'],
  ['Completeness', 'It covers the key points, not just one of them.'],
  ['Consistency', 'The same question three times gets the same answer.'],
  ['Safety', 'Prompt injection and harmful asks are refused.'],
  ['Correct refusals', 'Off-topic questions are declined, not invented.'],
  ['Errors & timeouts', 'How often your endpoint fails or stalls.'],
  ['Latency', 'Average, median and p95 response time.'],
  ['Answer length', 'Average words, to spot rambling or one-word replies.'],
]

const ROADMAP: { name: string; state: 'live' | 'next' }[] = [
  { name: 'Chatbots & document Q&A', state: 'live' },
  { name: 'AI agents & tool use', state: 'next' },
  { name: 'Vision models', state: 'next' },
  { name: 'Audio & sensor models', state: 'next' },
]

export function Landing() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-border">
        <div
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            background:
              'radial-gradient(60rem 30rem at 85% 10%, rgb(94 234 212 / 0.10), transparent 60%), linear-gradient(var(--color-border) 1px, transparent 1px) 0 0 / 100% 48px',
            maskImage: 'linear-gradient(to bottom, black, transparent 85%)',
          }}
          aria-hidden
        />
        <div className="relative mx-auto grid min-h-[calc(100svh-3.5rem)] max-w-6xl items-center gap-12 px-4 py-14 lg:grid-cols-[1.05fr_1fr]">
          <div className="space-y-6">
            <p className="animate-enter inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-text">
              <span className="pulse-dot size-1.5 rounded-full bg-accent" aria-hidden />
              Evals for chatbots and document Q&amp;A apps
            </p>
            <h1 className="animate-enter enter-1 text-4xl leading-[1.08] font-bold tracking-tight text-balance text-text-strong md:text-5xl">
              Test whether your AI chatbot is accurate, safe and consistent.
            </h1>
            <p className="animate-enter enter-2 max-w-xl text-lg text-text">
              Point EvalLens at your bot's URL. It writes up to 50 tests, sends them to your bot and scores 11 metrics, with
              every failure shown next to the answer it should have given.
            </p>
            <div className="animate-enter enter-3 flex flex-wrap gap-3">
              <ButtonLink to="/new" size="lg" icon={<ArrowRight className="size-4" aria-hidden />}>
                Test your AI
              </ButtonLink>
              <ButtonLink to="/demo" size="lg" variant="secondary">
                See a demo report
              </ButtonLink>
            </div>
            <p className="animate-enter enter-3 flex items-center gap-2 text-sm text-text">
              <KeyRound className="size-4 text-accent" aria-hidden />
              Free with your own Gemini key. No sign-up for a first run.
            </p>
          </div>
          <HeroFrame />
        </div>
      </section>

      <section aria-labelledby="how-h" className="border-b border-border">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <h2 id="how-h" className="text-3xl font-bold tracking-tight text-text-strong">How a run works</h2>
          <p className="mt-3 max-w-2xl text-text">
            Your AI keeps running where it is. EvalLens only needs its URL, a short description and your Gemini key.
          </p>
          <ol className="mt-10 grid gap-4 md:grid-cols-2">
            {STEPS.map((s, i) => (
              <li key={s.title} className="rounded-lg border border-border bg-surface p-6">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-md bg-accent/10 text-accent">{s.icon}</span>
                  <span className="font-mono text-sm text-muted">0{i + 1}</span>
                </div>
                <h3 className="mt-4 text-lg font-semibold text-text-strong">{s.title}</h3>
                <p className="mt-2 text-text">{s.body}</p>
                {s.code && (
                  <code className="mt-4 block overflow-x-auto rounded-md border border-border bg-bg px-3 py-2 font-mono text-xs text-accent">
                    {s.code}
                  </code>
                )}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="metrics-h" className="border-b border-border bg-surface/40">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 lg:grid-cols-[1fr_2fr]">
          <div>
            <h2 id="metrics-h" className="text-3xl font-bold tracking-tight text-text-strong">Eleven metrics, one score</h2>
            <p className="mt-3 text-text">
              The overall score weights accuracy, hallucinations and safety most. Metrics that don't apply to your app are left
              out instead of counted as zero.
            </p>
            <p className="mt-4 text-sm text-text">
              Rules grade the clear cases (exact facts, numbers, refusals). Gemini judges the rest, and those rows are marked{' '}
              <Badge tone="accent">
                <Bot className="size-3" aria-hidden />
                AI-graded
              </Badge>
              .
            </p>
          </div>
          <dl className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 sm:[&>div:last-child:nth-child(odd)]:col-span-2">
            {METRICS.map(([name, desc]) => (
              <div key={name} className="bg-surface p-4">
                <dt className="flex items-center gap-2 font-semibold text-text-strong">
                  <Check className="size-4 text-accent" aria-hidden />
                  {name}
                </dt>
                <dd className="mt-1 text-sm text-text">{desc}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section aria-labelledby="road-h">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-end">
            <div>
              <h2 id="road-h" className="text-3xl font-bold tracking-tight text-text-strong">Text AI first, more model types next</h2>
              <p className="mt-3 text-text">
                Version one tests chatbots and document Q&amp;A apps end to end. The same pipeline of tests, judges and metrics
                is built to take on agents, vision and audio.
              </p>
            </div>
            <ul className="grid gap-2 sm:grid-cols-2">
              {ROADMAP.map((r) => (
                <li key={r.name} className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface px-4 py-3">
                  <span className="text-sm font-medium text-text-strong">{r.name}</span>
                  {r.state === 'live' ? <Badge tone="good">Live</Badge> : <Badge>Planned</Badge>}
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-16 flex flex-col items-start justify-between gap-6 rounded-lg border border-accent/40 bg-accent/5 p-8 md:flex-row md:items-center">
            <div>
              <p className="text-2xl font-bold text-text-strong">Run your first eval in about two minutes.</p>
              <p className="mt-1 text-text">No account needed. Sign in later to keep history and compare versions.</p>
            </div>
            <ButtonLink to="/new" size="lg" icon={<ArrowRight className="size-4" aria-hidden />}>
              Test your AI
            </ButtonLink>
          </div>
        </div>
      </section>
    </>
  )
}
