import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer } from 'recharts'
import { radarData } from '../../lib/metrics'
import type { Metrics } from '../../lib/types'
import { Card, CardHeader } from '../ui/Card'

export function RadarPanel({ metrics }: { metrics: Metrics }) {
  const data = radarData(metrics)
  return (
    <Card className="flex flex-col">
      <CardHeader title="Shape of quality" description="Outward is better on every axis." />
      <div className="h-72 px-2 py-3" role="img" aria-label={`Radar chart: ${data.map((d) => `${d.metric} ${Math.round(d.value)}`).join(', ')}`}>
        {data.length < 3 ? (
          <p className="p-4 text-sm text-muted">Not enough metrics measured to draw a chart.</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={data} outerRadius="66%" margin={{ top: 8, right: 40, bottom: 8, left: 40 }}>
              <PolarGrid stroke="var(--color-border)" />
              <PolarAngleAxis dataKey="metric" tick={{ fill: 'var(--color-text)', fontSize: 11 }} />
              <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
              <Radar
                dataKey="value"
                stroke="var(--color-accent)"
                strokeWidth={2}
                fill="var(--color-accent)"
                fillOpacity={0.22}
                isAnimationActive={!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches}
              />
            </RadarChart>
          </ResponsiveContainer>
        )}
      </div>
    </Card>
  )
}
