import type { ResultRow } from './types'

const COLUMNS: (keyof ResultRow)[] = [
  'test_id',
  'category',
  'question',
  'expected_answer',
  'actual_answer',
  'passed',
  'graded_by',
  'reason',
  'hallucination',
  'relevance',
  'completeness',
  'groundedness',
  'consistent',
  'latency_ms',
  'error',
]

/** RFC 4180 quoting; cells starting with = + - @ are prefixed so spreadsheets don't run them. */
export function csvCell(v: unknown): string {
  if (v == null) return ''
  let s = Array.isArray(v) ? v.join(' | ') : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: ResultRow[]): string {
  const lines = [COLUMNS.join(',')]
  for (const r of rows) lines.push(COLUMNS.map((c) => csvCell(r[c])).join(','))
  return lines.join('\r\n') + '\r\n'
}
