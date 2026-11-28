import { useEffect, useState } from 'react'
import { ApiError, getRunAuthed, getRunStatus } from '../lib/api'
import type { Run, RunStatus } from '../lib/types'

export type PollState =
  | { phase: 'polling'; status: RunStatus | null; since: number }
  | { phase: 'done'; run: Run }
  | { phase: 'error'; error: string; expired: boolean }

const INTERVAL_MS = 1500

/** Polls /runs/{id}/status every 1.5 s, then loads the full run. Saved runs (no live job)
 *  are loaded directly for their signed-in owner. */
export function useRunPoll(id: string, token?: string | null): PollState {
  const [state, setState] = useState<PollState>({ phase: 'polling', status: null, since: Date.now() })

  useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout>
    let failures = 0
    const since = Date.now()
    setState({ phase: 'polling', status: null, since })

    const loadSaved = async () => {
      try {
        const run = await getRunAuthed(id, token)
        if (live) setState({ phase: 'done', run })
      } catch (e) {
        if (live) setState({ phase: 'error', error: e instanceof Error ? e.message : String(e), expired: true })
      }
    }

    const tick = async () => {
      try {
        const status = await getRunStatus(id)
        failures = 0
        if (!live) return
        if (status.status === 'done') {
          const run = await getRunAuthed(id, token)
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
          await loadSaved()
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
  }, [id, token])

  return state
}
