import { ArrowRight } from 'lucide-react'
import { RunDashboard } from '../components/dashboard/RunDashboard'
import { ErrorState, Loading } from '../components/PageState'
import { ButtonLink } from '../components/ui/Button'
import { Callout } from '../components/ui/Callout'
import { useAsync } from '../hooks/useAsync'
import { getDemo } from '../lib/api'

export function Demo() {
  const state = useAsync(getDemo, [])
  if (state.status === 'loading') return <Loading label="Loading the demo run…" />
  if (state.status === 'error') return <ErrorState title="Couldn't load the demo" message={state.error} />
  return (
    <RunDashboard
      run={state.data}
      eyebrow="Demo · real recorded run"
      title={state.data.label || 'Demo run'}
      actions={
        <ButtonLink to="/new" icon={<ArrowRight className="size-4" aria-hidden />}>
          Test your own AI
        </ButtonLink>
      }
      notice={
        <Callout title="What you're looking at">
          <p>
            A real EvalLens run against a live document Q&amp;A app: a PDF study assistant (FastAPI + Gemini) that answers
            from notes a student uploads. Gemini wrote the tests from the same notes, EvalLens sent each one to the
            assistant's public API and graded every answer. Open a failure below to see exactly what went wrong.
          </p>
        </Callout>
      }
    />
  )
}
