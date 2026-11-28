import { useMemo, useState } from 'react'
import { Bot, Check, ChevronRight, Minus, Repeat, X } from 'lucide-react'
import { CATEGORY_LABEL, fmtMs } from '../../lib/metrics'
import { CATEGORIES, type Category, type ResultRow } from '../../lib/types'
import { Badge } from '../ui/Badge'
import { Card, CardHeader } from '../ui/Card'

type Show = 'failed' | 'all'

function Verdict({ row }: { row: ResultRow }) {
  if (row.error) return <Badge tone="bad"><X className="size-3" aria-hidden />Error</Badge>
  if (row.passed === null) return <Badge tone="warn"><Minus className="size-3" aria-hidden />Ungraded</Badge>
  return row.passed ? (
    <Badge tone="good"><Check className="size-3" aria-hidden />Pass</Badge>
  ) : (
    <Badge tone="bad"><X className="size-3" aria-hidden />Fail</Badge>
  )
}

function Block({ label, children, tone = 'plain' }: { label: string; children: React.ReactNode; tone?: 'plain' | 'bad' }) {
  return (
    <div>
      <p className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
      <div className={`rounded-md border px-3 py-2 text-sm whitespace-pre-wrap text-text-strong ${tone === 'bad' ? 'border-bad/40 bg-bad/5' : 'border-border bg-bg'}`}>
        {children}
      </div>
    </div>
  )
}

export function FailureView({ results }: { results: ResultRow[] }) {
  const failedCount = results.filter((r) => r.passed !== true).length
  const [show, setShow] = useState<Show>(failedCount ? 'failed' : 'all')
  const [cat, setCat] = useState<Category | 'all'>('all')

  const counts = useMemo(() => {
    const c = new Map<Category, number>()
    for (const r of results) c.set(r.category, (c.get(r.category) ?? 0) + 1)
    return c
  }, [results])

  const rows = results.filter((r) => (show === 'all' || r.passed !== true) && (cat === 'all' || r.category === cat))

  return (
    <Card>
      <CardHeader
        title="Test results"
        description={`${failedCount} of ${results.length} tests need attention. Open a row to see what went wrong.`}
        action={
          <div className="inline-flex rounded-md border border-border p-0.5" role="group" aria-label="Show">
            {(['failed', 'all'] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={show === s}
                onClick={() => setShow(s)}
                className={`btn h-8 rounded px-3 text-sm ${show === s ? 'bg-surface-2 font-semibold text-text-strong' : 'text-text hover:text-text-strong'}`}
              >
                {s === 'failed' ? `Failures (${failedCount})` : `All (${results.length})`}
              </button>
            ))}
          </div>
        }
      />
      <div className="flex flex-wrap gap-2 border-b border-border px-5 py-3" role="group" aria-label="Filter by category">
        {(['all', ...CATEGORIES] as const)
          .filter((c) => c === 'all' || counts.has(c))
          .map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={cat === c}
              onClick={() => setCat(c)}
              className={`btn h-8 rounded-full border px-3 text-xs font-medium ${cat === c ? 'border-accent bg-accent/10 text-accent' : 'border-border text-text hover:border-muted'}`}
            >
              {c === 'all' ? 'All categories' : `${CATEGORY_LABEL[c]} · ${counts.get(c)}`}
            </button>
          ))}
      </div>

      {rows.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-text">
          {show === 'failed' ? 'Nothing failed here. Nice.' : 'No tests in this category.'}
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((r) => (
            <li key={r.test_id}>
              <details className="group">
                <summary className="flex cursor-pointer list-none items-start gap-3 px-5 py-3.5 hover:bg-surface-2/60 [&::-webkit-details-marker]:hidden">
                  <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted transition-transform group-open:rotate-90" aria-hidden />
                  <span className="min-w-0 flex-1 text-sm text-text-strong">{r.question}</span>
                  <span className="hidden shrink-0 sm:inline">
                    <Badge>{CATEGORY_LABEL[r.category]}</Badge>
                  </span>
                  <span className="shrink-0">
                    <Verdict row={r} />
                  </span>
                </summary>
                <div className="grid gap-3 px-5 pt-1 pb-5 pl-12 md:grid-cols-2">
                  <Block label="Expected">{r.expected_answer}</Block>
                  <Block label="Your AI answered" tone={r.passed === false ? 'bad' : 'plain'}>
                    {r.actual_answer ?? <span className="text-bad">{r.error ?? 'No answer'}</span>}
                  </Block>
                  {r.repeat_answers && r.repeat_answers.length > 1 && (
                    <div className="md:col-span-2">
                      <Block label={`Asked ${r.repeat_answers.length}× · ${r.consistent ? 'answers agree' : 'answers differ'}`}>
                        <ol className="list-decimal space-y-1 pl-5">
                          {r.repeat_answers.map((a, i) => (
                            <li key={i}>{a}</li>
                          ))}
                        </ol>
                      </Block>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 md:col-span-2">
                    {r.graded_by === 'ai' && (
                      <Badge tone="accent" title="Graded by Gemini acting as judge">
                        <Bot className="size-3" aria-hidden />AI-graded
                      </Badge>
                    )}
                    {r.graded_by === 'cheap' && <Badge title="Graded by exact/keyword/fuzzy matching">Rule-graded</Badge>}
                    {r.hallucination && <Badge tone="bad">Hallucination</Badge>}
                    {r.consistent === false && <Badge tone="warn"><Repeat className="size-3" aria-hidden />Inconsistent</Badge>}
                    <span className="tabular font-mono text-xs text-muted">{fmtMs(r.latency_ms)}</span>
                    {r.reason && <p className="w-full text-sm text-text">{r.reason}</p>}
                  </div>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
