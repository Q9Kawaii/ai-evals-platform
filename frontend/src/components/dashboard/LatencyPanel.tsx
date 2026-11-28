import { fmtMs, fmtPct } from '../../lib/metrics'
import type { Metrics } from '../../lib/types'
import { Card, CardHeader } from '../ui/Card'

export function LatencyPanel({ metrics: m }: { metrics: Metrics }) {
  const rows: [string, string][] = [
    ['Average', fmtMs(m.latency_avg_ms)],
    ['Median (p50)', fmtMs(m.latency_p50_ms)],
    ['p95', fmtMs(m.latency_p95_ms)],
    ['Timeouts', fmtPct(m.timeout_rate)],
    ['Avg answer length', m.avg_answer_words == null ? '—' : `${Math.round(m.avg_answer_words)} words`],
    ['Tests run', String(m.total_tests ?? '—')],
    ['AI-graded', String(m.ai_graded ?? '—')],
  ]
  return (
    <Card>
      <CardHeader title="Speed & reliability" description="Measured from our server to your AI." />
      <dl className="divide-y divide-border">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between px-5 py-2.5 text-sm">
            <dt className="text-text">{k}</dt>
            <dd className="tabular font-mono font-semibold text-text-strong">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}
