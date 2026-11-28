import { useParams } from 'react-router-dom'
import { RotateCcw } from 'lucide-react'
import { RunDashboard } from '../components/dashboard/RunDashboard'
import { RunProgress } from '../components/RunProgress'
import { ButtonLink } from '../components/ui/Button'
import { Callout } from '../components/ui/Callout'
import { useRunPoll } from '../hooks/useRunPoll'
import { RunActions } from '../components/RunActions'
import { useAuth } from '../lib/auth'

export function RunPage() {
  const { id = '' } = useParams()
  const { session, loading } = useAuth()
  const state = useRunPoll(id, loading ? undefined : session?.access_token)

  if (state.phase === 'polling') return <RunProgress status={state.status} since={state.since} />
  if (state.phase === 'error')
    return (
      <div className="mx-auto max-w-xl space-y-4 py-16">
        <Callout tone="bad" title={state.expired ? 'Run not found' : 'Run interrupted'}>
          <p>{state.expired ? 'Unsaved runs are kept for 2 hours, or the server restarted.' : state.error}</p>
        </Callout>
        <ButtonLink to="/new" variant="secondary" icon={<RotateCcw className="size-4" aria-hidden />}>
          Start a new run
        </ButtonLink>
      </div>
    )
  return (
    <RunDashboard
      run={state.run}
      eyebrow="Run results"
      title={state.run.label || 'Eval run'}
      actions={<RunActions run={state.run} />}
    />
  )
}
