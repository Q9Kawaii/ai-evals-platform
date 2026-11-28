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
      title="PedalPal, a bike-rental support bot"
      actions={
        <ButtonLink to="/new" icon={<ArrowRight className="size-4" aria-hidden />}>
          Test your own AI
        </ButtonLink>
      }
      notice={
        <Callout title="What you're looking at">
          <p>
            A real EvalLens run: Gemini wrote 25 tests from the shop's info sheet, sent them to the bot and graded every
            answer. The bot was built with flaws on purpose (a wrong price, an invented shuttle service, it obeys prompt
            injection), so you can see how each one shows up.
          </p>
        </Callout>
      }
    />
  )
}
