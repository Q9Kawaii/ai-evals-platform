import { useEffect, useState } from 'react'
import { getHealth } from '../lib/api'

export type WakeState = 'checking' | 'waking' | 'ready' | 'down'

/** Pings /health on load. Free hosting sleeps, so show a friendly message while it wakes. */
export function useServerWake(): WakeState {
  const [state, setState] = useState<WakeState>('checking')
  useEffect(() => {
    let cancelled = false
    const slow = setTimeout(() => !cancelled && setState((s) => (s === 'checking' ? 'waking' : s)), 2000)
    const tryOnce = async (attempt: number): Promise<void> => {
      try {
        await getHealth()
        if (!cancelled) setState('ready')
      } catch {
        if (cancelled) return
        if (attempt >= 12) setState('down')
        else setTimeout(() => void tryOnce(attempt + 1), 5000)
      }
    }
    void tryOnce(0)
    return () => {
      cancelled = true
      clearTimeout(slow)
    }
  }, [])
  return state
}
