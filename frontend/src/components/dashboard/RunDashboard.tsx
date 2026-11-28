import type { ReactNode } from 'react'
import { SCORE_METRICS, tone } from '../../lib/metrics'
import type { Run } from '../../lib/types'
import { FailureView } from './FailureView'
import { LatencyPanel } from './LatencyPanel'
import { MetricGrid } from './MetricGrid'
import { RadarPanel } from './RadarPanel'
import { ScoreRing } from './ScoreRing'

function summary(run: Run): string {
  const m = run.metrics
  const weakest = SCORE_METRICS.filter((x) => m[x.key] != null)
    .map((x) => ({ x, v: x.inverted ? 100 - (m[x.key] as number) : (m[x.key] as number) }))
    .sort((a, b) => a.v - b.v)[0]
  const passed = run.results.filter((r) => r.passed === true).length
  const base = `${passed} of ${run.results.length} tests passed.`
  if (!weakest || tone(weakest.v) === 'good') return `${base} No weak spots stood out.`
  return `${base} Biggest weak spot: ${weakest.x.label.toLowerCase()}.`
}

/** Full results view. `actions` slot holds page-specific buttons (export, share, save). */
export function RunDashboard({ run, title, eyebrow, actions, notice }: {
  run: Run
  title: ReactNode
  eyebrow?: ReactNode
  actions?: ReactNode
  notice?: ReactNode
}) {
  const created = new Date(run.created_at * 1000)
  return (
    <div className="space-y-6">
      <header className="animate-enter flex flex-col gap-6 rounded-lg border border-border bg-surface p-6 md:flex-row md:items-center">
        <ScoreRing score={run.metrics.overall_score} />
        <div className="min-w-0 flex-1 space-y-2">
          {eyebrow && <p className="text-xs font-semibold tracking-wide text-accent uppercase">{eyebrow}</p>}
          <h1 className="text-2xl font-bold text-balance text-text-strong">{title}</h1>
          <p className="text-text">{summary(run)}</p>
          <p className="flex flex-wrap gap-x-1 font-mono text-xs text-muted">
            <span className="max-w-full truncate" title={run.target_url}>{run.target_url}</span>
            <span>
              · {run.app_type === 'rag' ? 'Document Q&A' : 'Chatbot'} ·{' '}
              <time dateTime={created.toISOString()}>{created.toLocaleString()}</time>
            </span>
          </p>
          {actions && <div className="flex flex-wrap gap-2 pt-2">{actions}</div>}
        </div>
      </header>
      {notice}
      <section aria-labelledby="metrics-h" className="space-y-3">
        <h2 id="metrics-h" className="text-lg font-semibold text-text-strong">Metrics</h2>
        <MetricGrid metrics={run.metrics} />
      </section>
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <RadarPanel metrics={run.metrics} />
        <LatencyPanel metrics={run.metrics} />
      </div>
      <FailureView results={run.results} />
    </div>
  )
}
