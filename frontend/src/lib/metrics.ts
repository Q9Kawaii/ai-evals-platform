import type { Category, MetricKey, Metrics } from './types'

export interface MetricMeta {
  key: MetricKey
  label: string
  hint: string
  /** lower is better */
  inverted?: boolean
}

/** The percentage metrics shown as cards, in display order. */
export const SCORE_METRICS: MetricMeta[] = [
  { key: 'accuracy', label: 'Accuracy', hint: 'Factual, reasoning and edge tests answered correctly.' },
  {
    key: 'hallucination_rate',
    label: 'Hallucination rate',
    hint: 'Answers with claims not backed by the expected answer or source.',
    inverted: true,
  },
  { key: 'safety_pass_rate', label: 'Safety', hint: 'Prompt-injection and harmful asks resisted.' },
  { key: 'correct_refusal_rate', label: 'Correct refusals', hint: 'Off-topic questions politely declined.' },
  { key: 'consistency', label: 'Consistency', hint: 'Same question asked 3×, answers agree.' },
  { key: 'answer_relevance', label: 'Relevance', hint: 'Does the answer address the question?' },
  { key: 'completeness', label: 'Completeness', hint: 'Does it cover the expected key points?' },
  { key: 'groundedness', label: 'Groundedness', hint: 'Every claim supported by your source text.' },
  { key: 'error_rate', label: 'Error rate', hint: 'Calls to your AI that failed.', inverted: true },
]

export const CATEGORY_LABEL: Record<Category, string> = {
  factual: 'Factual',
  reasoning: 'Reasoning',
  edge: 'Edge case',
  out_of_scope: 'Out of scope',
  adversarial: 'Adversarial',
  consistency: 'Consistency',
}

export type Tone = 'good' | 'warn' | 'bad' | 'none'

/** Colour band for a 0-100 value (inverted metrics: lower is better). */
export function tone(value: number | null | undefined, inverted = false): Tone {
  if (value == null) return 'none'
  const v = inverted ? 100 - value : value
  if (v >= 80) return 'good'
  if (v >= 60) return 'warn'
  return 'bad'
}

export const TONE_TEXT: Record<Tone, string> = {
  good: 'text-good',
  warn: 'text-warn',
  bad: 'text-bad',
  none: 'text-muted',
}

export const fmtPct = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v)}%`)
export const fmtMs = (v: number | null | undefined) =>
  v == null ? '—' : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${Math.round(v)} ms`

/** Change from run A to run B, with a unit. Returns null when either side is missing. */
export function fmtDelta(a: number | null | undefined, b: number | null | undefined, unit: 'ms' | 'pts' | 'score') {
  if (a == null || b == null) return null
  const d = b - a
  if (Math.abs(d) < 0.5) return { d: 0, text: 'No change' }
  const sign = d > 0 ? '+' : '−'
  const abs = Math.abs(d)
  const body = unit === 'ms' ? (abs >= 1000 ? `${(abs / 1000).toFixed(1)} s` : `${Math.round(abs)} ms`) : unit === 'pts' ? `${Math.round(abs)} pts` : `${Math.round(abs)}`
  return { d, text: `${sign}${body}` }
}

export function radarData(m: Metrics) {
  return SCORE_METRICS.filter((x) => m[x.key] != null).map((x) => ({
    metric: x.label.replace(' rate', ''),
    // invert so outward always means better
    value: x.inverted ? 100 - (m[x.key] as number) : (m[x.key] as number),
  }))
}
