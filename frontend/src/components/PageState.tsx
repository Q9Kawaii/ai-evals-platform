import { Spinner } from './ui/Spinner'
import { Callout } from './ui/Callout'

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-[80vh] items-center justify-center gap-3 text-text">
      <Spinner className="size-5 text-accent" />
      {label}
    </div>
  )
}

export function ErrorState({ title = 'Something went wrong', message }: { title?: string; message: string }) {
  return (
    <div className="mx-auto max-w-xl py-16">
      <Callout tone="bad" title={title}>
        <p>{message}</p>
      </Callout>
    </div>
  )
}
