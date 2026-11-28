import { useEffect, useState } from 'react'
import { fmtPct } from '../lib/metrics'
import type { RunStatus } from '../lib/types'
import { Card } from './ui/Card'
import { Spinner } from './ui/Spinner'

const LIVE: { key: 'accuracy' | 'safety_pass_rate' | 'hallucination_rate' | 'error_rate'; label: string }[] = [
  { key: 'accuracy', label: 'Accuracy so far' },
  { key: 'safety_pass_rate', label: 'Safety so far' },
  { key: 'hallucination_rate', label: 'Hallucinations' },
  { key: 'error_rate', label: 'Errors' },
]

export function RunProgress({ status, since }: { status: RunStatus | null; since: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const done = status?.done ?? 0
  const total = status?.total ?? 0
  const pct = total ? Math.round((100 * done) / total) : 0
  const elapsed = Math.round((now - since) / 1000)
  const waking = done === 0 && elapsed >= 5

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-6">
      <div>
        <h1 className="text-2xl font-bold text-text-strong">Running your tests</h1>
        <p className="mt-1 text-text">Keep this tab open. Results appear as soon as the last test is graded.</p>
      </div>
      <Card className="space-y-5 p-6">
        <div className="flex items-center justify-between gap-4">
          <p className="flex items-center gap-2 font-medium text-text-strong" role="status" aria-live="polite">
            <Spinner className="size-4 text-accent" />
            {status == null
              ? 'Starting…'
              : waking
                ? 'Waking up your AI… free hosting can take up to a minute.'
                : `${done} of ${total} tests done`}
          </p>
          <span className="tabular font-mono text-sm text-muted">{elapsed}s</span>
        </div>
        <div
          className="h-2.5 overflow-hidden rounded-full bg-surface-2"
          role="progressbar"
          aria-label="Run progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div
            className={`h-full rounded-full bg-accent ${done === 0 ? 'shimmer w-full bg-transparent' : ''}`}
            style={done ? { width: `${pct}%`, transition: 'width 600ms var(--ease-out-quart)' } : undefined}
          />
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {LIVE.map((m) => (
            <div key={m.key} className="rounded-md border border-border bg-bg p-3">
              <dt className="text-xs text-muted">{m.label}</dt>
              <dd className="tabular mt-1 text-xl font-bold text-text-strong">{fmtPct(status?.partial_metrics[m.key])}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  )
}
