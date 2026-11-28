import { useEffect, useState } from 'react'
import { ApiError, getRun, getRunStatus } from '../lib/api'
import type { Run, RunStatus } from '../lib/types'

export type PollState =
  | { phase: 'polling'; status: RunStatus | null; since: number }
  | { phase: 'done'; run: Run }
  | { phase: 'error'; error: string; expired: boolean }

const INTERVAL_MS = 1500

/** Polls /runs/{id}/status every 1.5 s, then loads the full run once it finishes. */
export function useRunPoll(id: string): PollState {
  const [state, setState] = useState<PollState>({ phase: 'polling', status: null, since: Date.now() })

  useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout>
    let failures = 0
    const since = Date.now()
    setState({ phase: 'polling', status: null, since })

    const tick = async () => {
      try {
        const status = await getRunStatus(id)
        failures = 0
        if (!live) return
        if (status.status === 'done') {
          const run = await getRun(id)
          if (live) setState({ phase: 'done', run })
          return
        }
        if (status.status === 'failed') {
          setState({ phase: 'error', error: status.error ?? 'The run failed.', expired: false })
          return
        }
        setState({ phase: 'polling', status, since })
      } catch (e) {
        if (!live) return
        if (e instanceof ApiError && e.status === 404) {
          setState({ phase: 'error', error: e.message, expired: true })
          return
        }
        if (++failures >= 8) {
          setState({ phase: 'error', error: 'Lost contact with the server. The run may have been interrupted.', expired: false })
          return
        }
      }
      timer = setTimeout(() => void tick(), INTERVAL_MS)
    }
    void tick()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [id])

  return state
}
