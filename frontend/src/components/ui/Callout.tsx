import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'

type Tone = 'info' | 'good' | 'warn' | 'bad'
const STYLE: Record<Tone, string> = {
  info: 'border-accent/40 bg-accent/5',
  good: 'border-good/40 bg-good/5',
  warn: 'border-warn/50 bg-warn/5',
  bad: 'border-bad/50 bg-bad/5',
}
const ICON: Record<Tone, ReactNode> = {
  info: <Info className="size-4 text-accent" aria-hidden />,
  good: <CheckCircle2 className="size-4 text-good" aria-hidden />,
  warn: <AlertTriangle className="size-4 text-warn" aria-hidden />,
  bad: <XCircle className="size-4 text-bad" aria-hidden />,
}

export function Callout({ tone = 'info', title, children }: { tone?: Tone; title?: ReactNode; children?: ReactNode }) {
  return (
    <div
      role={tone === 'bad' ? 'alert' : 'status'}
      className={`animate-fade flex gap-3 rounded-md border px-4 py-3 text-sm ${STYLE[tone]}`}
    >
      <span className="mt-0.5 shrink-0">{ICON[tone]}</span>
      <div className="min-w-0 space-y-1 text-text">
        {title && <p className="font-semibold text-text-strong">{title}</p>}
        {children}
      </div>
    </div>
  )
}
