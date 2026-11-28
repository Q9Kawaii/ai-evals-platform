/** Lens mark: a ring with a check, in the accent colour. */
export function Logo({ className = 'size-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="var(--color-surface-2)" />
      <circle cx="14.5" cy="14.5" r="7.5" fill="none" stroke="var(--color-accent)" strokeWidth="2.5" />
      <path d="m20 20 5 5" stroke="var(--color-accent)" strokeWidth="2.5" strokeLinecap="round" />
      <path d="m11 14.8 2.4 2.4 4.4-4.8" fill="none" stroke="var(--color-text-strong)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
