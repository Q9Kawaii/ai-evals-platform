import { createContext, use, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

interface AuthCtx {
  session: Session | null
  loading: boolean
  /** false until Supabase env vars are configured */
  enabled: boolean
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthCtx>({ session: null, loading: false, enabled: false, signOut: async () => {} })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(Boolean(supabase))

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const value: AuthCtx = {
    session,
    loading,
    enabled: Boolean(supabase),
    signOut: async () => {
      await supabase?.auth.signOut()
    },
  }
  return <AuthContext value={value}>{children}</AuthContext>
}

export const useAuth = () => use(AuthContext)
