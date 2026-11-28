import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { Button } from '../components/ui/Button'
import { Callout } from '../components/ui/Callout'
import { Card } from '../components/ui/Card'
import { Field, Input } from '../components/ui/Field'
import { Loading } from '../components/PageState'

type Mode = 'signin' | 'signup' | 'forgot' | 'reset'

const TITLES: Record<Mode, string> = {
  signin: 'Sign in to EvalLens',
  signup: 'Create your account',
  forgot: 'Reset your password',
  reset: 'Choose a new password',
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9Z" />
    </svg>
  )
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
      <path d="M12 .5a11.5 11.5 0 0 0-3.6 22.4c.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0c2.2-1.5 3.2-1.2 3.2-1.2.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  )
}

export function Login() {
  const { session, loading, enabled } = useAuth()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = params.get('next')?.startsWith('/') ? (params.get('next') as string) : '/history'
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setMode('reset')
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (!enabled)
    return (
      <div className="mx-auto max-w-md py-12">
        <Callout tone="warn" title="Accounts aren't switched on yet">
          <p>This deployment has no Supabase project configured. You can still run evals as a guest; results just aren't saved.</p>
        </Callout>
      </div>
    )
  if (loading) return <Loading />
  if (session && mode !== 'reset') return <Navigate to={next} replace />

  const redirectTo = `${window.location.origin}${next}`

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } })
        if (error) throw error
        if (!data.session) setNotice('Check your inbox to confirm your email, then sign in.')
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/login` })
        if (error) throw error
        setNotice('If that email has an account, a reset link is on its way.')
      } else {
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        navigate(next, { replace: true })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function oauth(provider: 'google' | 'github') {
    setError(null)
    const { error } = await supabase!.auth.signInWithOAuth({ provider, options: { redirectTo } })
    if (error) setError(error.message)
  }

  const needsPassword = mode !== 'forgot'
  const needsEmail = mode !== 'reset'

  return (
    <div className="mx-auto max-w-md py-6">
      <Card className="animate-enter p-6">
        <h1 className="text-xl font-bold text-text-strong">{TITLES[mode]}</h1>
        <p className="mt-1 text-sm text-text">Save runs, compare versions and share reports.</p>

        {(mode === 'signin' || mode === 'signup') && (
          <>
            <div className="mt-6 grid gap-2">
              <Button variant="secondary" icon={<GoogleIcon />} onClick={() => void oauth('google')}>
                Continue with Google
              </Button>
              <Button variant="secondary" icon={<GitHubIcon />} onClick={() => void oauth('github')}>
                Continue with GitHub
              </Button>
            </div>
            <div className="my-6 flex items-center gap-3 text-xs text-muted" aria-hidden>
              <span className="h-px flex-1 bg-border" />
              or with email
              <span className="h-px flex-1 bg-border" />
            </div>
          </>
        )}

        <form onSubmit={submit} className={`space-y-4 ${mode === 'forgot' || mode === 'reset' ? 'mt-6' : ''}`} noValidate={false}>
          {needsEmail && (
            <Field label="Email">
              {(p) => (
                <Input {...p} type="email" name="email" autoComplete="email" spellCheck={false} required value={email} onChange={(e) => setEmail(e.target.value)} />
              )}
            </Field>
          )}
          {needsPassword && (
            <Field label={mode === 'reset' ? 'New password' : 'Password'} hint={mode === 'signin' ? undefined : 'At least 8 characters.'}>
              {(p) => (
                <Input
                  {...p}
                  type="password"
                  name="password"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  required
                  minLength={mode === 'signin' ? undefined : 8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              )}
            </Field>
          )}
          {error && <Callout tone="bad">{error}</Callout>}
          {notice && <Callout tone="good">{notice}</Callout>}
          <Button type="submit" className="w-full" loading={busy}>
            {mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : 'Save new password'}
          </Button>
        </form>

        <div className="mt-5 flex flex-wrap justify-between gap-2 text-sm">
          {mode === 'signin' ? (
            <>
              <button type="button" className="text-accent underline-offset-4 hover:underline" onClick={() => setMode('signup')}>
                Create an account
              </button>
              <button type="button" className="text-text underline-offset-4 hover:text-text-strong hover:underline" onClick={() => setMode('forgot')}>
                Forgot password?
              </button>
            </>
          ) : mode !== 'reset' ? (
            <button type="button" className="text-accent underline-offset-4 hover:underline" onClick={() => setMode('signin')}>
              ← Back to sign in
            </button>
          ) : null}
        </div>
      </Card>
    </div>
  )
}
