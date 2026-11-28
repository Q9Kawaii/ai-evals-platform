import { ArrowLeft, SearchX } from 'lucide-react'
import { ButtonLink } from '../components/ui/Button'

export function NotFound() {
  return (
    <section className="mx-auto flex max-w-md flex-col items-center gap-4 py-20 text-center">
      <SearchX className="size-10 text-accent" aria-hidden />
      <h1 className="text-3xl font-bold text-text-strong">Page not found</h1>
      <p className="text-text">That link doesn't point to anything here. It may have been mistyped or moved.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <ButtonLink to="/" variant="secondary" icon={<ArrowLeft className="size-4" aria-hidden />}>
          Back to home
        </ButtonLink>
        <ButtonLink to="/demo">See the demo report</ButtonLink>
      </div>
    </section>
  )
}
