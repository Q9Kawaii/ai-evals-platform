import { createContext, use, useEffect, useReducer, type Dispatch, type ReactNode } from 'react'
import { loadDraft, reducer, saveDraft, type Action, type WizardState } from './state'

interface Ctx {
  state: WizardState
  dispatch: Dispatch<Action>
  set: (patch: Partial<WizardState>) => void
  go: (step: number) => void
}

const WizardContext = createContext<Ctx | null>(null)

export function WizardProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadDraft)
  useEffect(() => {
    const t = setTimeout(() => saveDraft(state), 300)
    return () => clearTimeout(t)
  }, [state])
  const value: Ctx = {
    state,
    dispatch,
    set: (patch) => dispatch({ type: 'set', patch }),
    go: (step) => {
      dispatch({ type: 'go', step })
      window.scrollTo({ top: 0 })
    },
  }
  return <WizardContext value={value}>{children}</WizardContext>
}

export function useWizard(): Ctx {
  const ctx = use(WizardContext)
  if (!ctx) throw new Error('useWizard must be used inside <WizardProvider>')
  return ctx
}
