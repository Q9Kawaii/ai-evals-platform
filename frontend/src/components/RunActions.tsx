import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Check, Copy, Download, Link2, Link2Off, LogIn, Plus, Save } from 'lucide-react'
import { saveRun, setShare } from '../lib/api'
import { useAuth } from '../lib/auth'
import { toCsv } from '../lib/csv'
import type { Run } from '../lib/types'
import { Button, ButtonLink } from './ui/Button'
import { Callout } from './ui/Callout'

export function downloadCsv(run: Run) {
  const blob = new Blob([toCsv(run.results)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `evallens-${(run.label || run.run_id).replace(/[^\w-]+/g, '_')}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function ShareControls({ savedId, initial, token }: { savedId: string; initial: string | null; token: string }) {
  const [shareToken, setShareToken] = useState<string | null>(initial)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const link = shareToken ? `${window.location.origin}/share/${shareToken}` : null

  async function toggle(enabled: boolean) {
    setBusy(true)
    setError(null)
    try {
      setShareToken((await setShare(savedId, enabled, token)).share_token)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Copy failed. Select the link and copy it manually.')
    }
  }

  return (
    <>
      {link ? (
        <>
          <Button variant="secondary" size="sm" icon={copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />} onClick={() => void copy()}>
            {copied ? 'Link copied' : 'Copy share link'}
          </Button>
          <Button variant="ghost" size="sm" loading={busy} icon={<Link2Off className="size-4" aria-hidden />} onClick={() => void toggle(false)}>
            Turn off sharing
          </Button>
        </>
      ) : (
        <Button variant="secondary" size="sm" loading={busy} icon={<Link2 className="size-4" aria-hidden />} onClick={() => void toggle(true)}>
          Create share link
        </Button>
      )}
      {link && (
        <p className="w-full font-mono text-xs break-all text-text" aria-live="polite">
          Anyone with this link can view the report: {link}
        </p>
      )}
      {error && <div className="w-full"><Callout tone="bad">{error}</Callout></div>}
    </>
  )
}

/** Buttons on a finished run: save (guests), share (saved), export, new run. */
export function RunActions({ run, onSaved }: { run: Run; onSaved?: (r: Run) => void }) {
  const { session, enabled } = useAuth()
  const location = useLocation()
  const [saving, setSaving] = useState(false)
  const [savedId, setSavedId] = useState<string | null>(run.saved_run_id ?? null)
  const [error, setError] = useState<string | null>(null)
  const token = session?.access_token

  async function save() {
    if (!token) return
    setSaving(true)
    setError(null)
    try {
      const r = await saveRun(run.run_id, token)
      setSavedId(r.saved_run_id ?? null)
      onSaved?.(r)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {enabled && !session && (
        <ButtonLink to={`/login?next=${encodeURIComponent(location.pathname)}`} size="sm" icon={<LogIn className="size-4" aria-hidden />}>
          Sign in to save this run
        </ButtonLink>
      )}
      {session && !savedId && (
        <Button size="sm" loading={saving} icon={<Save className="size-4" aria-hidden />} onClick={() => void save()}>
          Save to history
        </Button>
      )}
      <Button variant="secondary" size="sm" icon={<Download className="size-4" aria-hidden />} onClick={() => downloadCsv(run)}>
        Export CSV
      </Button>
      <ButtonLink to="/new" variant="ghost" size="sm" icon={<Plus className="size-4" aria-hidden />}>
        New run
      </ButtonLink>
      {session && savedId && token && <ShareControls savedId={savedId} initial={run.share_token ?? null} token={token} />}
      {error && <div className="w-full"><Callout tone="bad" title="Couldn't save">{error}</Callout></div>}
    </>
  )
}
