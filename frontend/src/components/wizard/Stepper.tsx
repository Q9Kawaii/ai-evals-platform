import { Check } from 'lucide-react'
import { STEPS } from './state'

/** Progress indicator. Steps before `current` are clickable to go back. */
export function Stepper({ current, onGo }: { current: number; onGo: (i: number) => void }) {
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label="Steps">
      {STEPS.map((label, i) => {
        const done = i < current
        const active = i === current
        const content = (
          <>
            <span
              className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                done ? 'border-accent bg-accent text-on-accent' : active ? 'border-accent text-accent' : 'border-border text-muted'
              }`}
            >
              {done ? <Check className="size-3.5" aria-hidden /> : i + 1}
            </span>
            <span className={`hidden text-sm sm:inline ${active ? 'font-semibold text-text-strong' : 'text-text'}`}>{label}</span>
          </>
        )
        return (
          <li key={label} aria-current={active ? 'step' : undefined}>
            <div className={`h-1 rounded-full ${i <= current ? 'bg-accent' : 'bg-surface-2'}`} aria-hidden />
            {done ? (
              <button type="button" onClick={() => onGo(i)} className="btn mt-2 flex items-center gap-2 rounded-md text-left hover:text-text-strong">
                {content}
                <span className="sr-only">(go back to this step)</span>
              </button>
            ) : (
              <div className="mt-2 flex items-center gap-2">{content}</div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

export function StepNav({ onBack, children }: { onBack?: () => void; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
      {onBack ? (
        <button type="button" onClick={onBack} className="btn h-11 rounded-md px-4 text-sm font-medium text-text hover:bg-surface-2 hover:text-text-strong">
          ← Back
        </button>
      ) : (
        <span />
      )}
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}
