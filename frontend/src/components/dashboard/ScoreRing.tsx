import { tone, TONE_TEXT } from '../../lib/metrics'

/** Overall 0-100 score as a ring. Colour + number + label, never colour alone. */
export function ScoreRing({ score, size = 168, label = 'Overall score' }: { score: number | null | undefined; size?: number; label?: string }) {
  const r = 44
  const c = 2 * Math.PI * r
  const v = score == null ? 0 : Math.max(0, Math.min(100, score))
  const t = tone(score)
  const verdict = score == null ? 'Not scored' : t === 'good' ? 'Strong' : t === 'warn' ? 'Needs work' : 'Weak'
  return (
    <figure className="flex flex-col items-center" aria-label={`${label}: ${score == null ? 'not available' : Math.round(v)} out of 100`}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" className={`size-full -rotate-90 ${TONE_TEXT[t]}`} aria-hidden="true">
          <circle cx="50" cy="50" r={r} fill="none" stroke="var(--color-surface-2)" strokeWidth="8" />
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - v / 100)}
            style={{ transition: 'stroke-dashoffset 900ms var(--ease-out-quart)' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="tabular text-4xl font-bold text-text-strong">{score == null ? '—' : Math.round(v)}</span>
          <span className="text-xs text-muted">/ 100</span>
        </div>
      </div>
      <figcaption className="mt-2 text-center">
        <span className="block text-sm font-medium text-text-strong">{label}</span>
        <span className={`text-xs font-semibold ${TONE_TEXT[t]}`}>{verdict}</span>
      </figcaption>
    </figure>
  )
}
