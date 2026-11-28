import { useParams } from 'react-router-dom'
import { ArrowRight, Download } from 'lucide-react'
import { RunDashboard } from '../components/dashboard/RunDashboard'
import { ErrorState, Loading } from '../components/PageState'
import { downloadCsv } from '../components/RunActions'
import { Button, ButtonLink } from '../components/ui/Button'
import { useAsync } from '../hooks/useAsync'
import { getShared } from '../lib/api'

export function SharedRun() {
  const { token = '' } = useParams()
  const state = useAsync(() => getShared(token), [token])
  if (state.status === 'loading') return <Loading label="Loading shared report…" />
  if (state.status === 'error') return <ErrorState title="Report not available" message={state.error} />
  const run = state.data
  return (
    <RunDashboard
      run={run}
      eyebrow="Shared report · read-only"
      title={run.label || 'Eval run'}
      actions={
        <>
          <Button variant="secondary" size="sm" icon={<Download className="size-4" aria-hidden />} onClick={() => downloadCsv(run)}>
            Export CSV
          </Button>
          <ButtonLink to="/new" size="sm" variant="ghost" icon={<ArrowRight className="size-4" aria-hidden />}>
            Test your own AI
          </ButtonLink>
        </>
      }
    />
  )
}
