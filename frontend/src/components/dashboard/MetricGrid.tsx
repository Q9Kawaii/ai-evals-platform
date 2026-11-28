import { fmtPct, SCORE_METRICS, tone, TONE_TEXT } from '../../lib/metrics'
import type { Metrics } from '../../lib/types'

const BAR: Record<string, string> = { good: 'bg-good', warn: 'bg-warn', bad: 'bg-bad', none: 'bg-border' }

export function MetricGrid({ metrics }: { metrics: Metrics }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {SCORE_METRICS.map((m) => {
        const v = metrics[m.key]
        const t = tone(v, m.inverted)
        return (
          <li key={m.key} className="rounded-lg border border-border bg-surface p-4">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-medium text-text">{m.label}</h3>
              <span className={`tabular text-2xl font-bold ${v == null ? 'text-muted' : TONE_TEXT[t]}`}>{fmtPct(v)}</span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
              <div
                className={`h-full rounded-full ${BAR[t]}`}
                style={{ width: `${v ?? 0}%`, transition: 'width 700ms var(--ease-out-quart)' }}
              />
            </div>
            <p className="mt-2 text-xs text-muted">
              {v == null ? 'Not measured in this run.' : m.hint}
              {m.inverted && v != null && <span className="sr-only"> Lower is better.</span>}
            </p>
          </li>
        )
      })}
    </ul>
  )
}
