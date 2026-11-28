import { useState } from 'react'
import { Plug, Plus, Trash2 } from 'lucide-react'
import { testConnection } from '../../lib/api'
import { fmtMs } from '../../lib/metrics'
import type { Method } from '../../lib/types'
import { Button } from '../ui/Button'
import { Callout } from '../ui/Callout'
import { Card, CardHeader } from '../ui/Card'
import { Field, Input, Select, Textarea } from '../ui/Field'
import { StepNav } from './Stepper'
import { newId, targetOf } from './state'
import { useWizard } from './WizardContext'

function validate(url: string, method: Method, body: string, path: string): Record<string, string> {
  const e: Record<string, string> = {}
  try {
    const u = new URL(url.trim())
    if (!['http:', 'https:'].includes(u.protocol)) e.url = 'Use an http:// or https:// URL.'
  } catch {
    e.url = 'Enter the full URL, e.g. https://my-bot.onrender.com/ask'
  }
  if (method === 'GET') {
    if (!url.includes('{{question}}')) e.url = 'For GET, put {{question}} in the URL, e.g. ?q={{question}}'
  } else {
    if (!body.includes('{{question}}')) e.body = 'The body must contain {{question}}.'
    else {
      try {
        JSON.parse(body.replace('{{question}}', 'x'))
      } catch {
        e.body = 'This is not valid JSON once the question is inserted.'
      }
    }
  }
  if (!path.trim()) e.path = 'Say where the answer is, e.g. answer or data.reply'
  return e
}

export function ConnectStep() {
  const { state: s, set, go } = useWizard()
  const [testing, setTesting] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const [touched, setTouched] = useState(false)
  const errors = validate(s.url, s.method, s.bodyTemplate, s.responsePath)
  const shown = touched ? errors : {}
  const valid = Object.keys(errors).length === 0

  async function runTest() {
    setTouched(true)
    if (!valid) return
    setTesting(true)
    setApiError(null)
    try {
      set({ connection: await testConnection(targetOf(s)) })
    } catch (e) {
      setApiError(e instanceof Error ? e.message : String(e))
    } finally {
      setTesting(false)
    }
  }

  const c = s.connection
  return (
    <Card>
      <CardHeader as="h2" title="Connect your AI" description="Your AI stays where it runs. We send it questions over HTTPS, the same way your users do." />
      <div className="space-y-5 p-5">
        <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
          <Field label="Method">
            {(p) => (
              <Select {...p} value={s.method} onChange={(e) => set({ method: e.target.value as Method })}>
                <option>POST</option>
                <option>GET</option>
                <option>PUT</option>
              </Select>
            )}
          </Field>
          <Field label="Endpoint URL" error={shown.url} hint="Must be publicly reachable. Private and internal addresses are blocked.">
            {(p) => (
              <Input
                {...p}
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                placeholder="https://my-bot.onrender.com/ask"
                value={s.url}
                onChange={(e) => set({ url: e.target.value })}
                className="font-mono"
              />
            )}
          </Field>
        </div>

        {s.method !== 'GET' && (
          <Field label="Request body (JSON)" error={shown.body} hint={<>We replace <code className="font-mono text-accent">{'{{question}}'}</code> with each test question, safely escaped.</>}>
            {(p) => (
              <Textarea {...p} spellCheck={false} rows={3} className="font-mono" value={s.bodyTemplate} onChange={(e) => set({ bodyTemplate: e.target.value })} />
            )}
          </Field>
        )}

        <Field label="Where is the answer in the response?" error={shown.path} hint="Dot path into the JSON reply: answer · data.reply · choices.0.message.content">
          {(p) => (
            <Input {...p} spellCheck={false} autoComplete="off" className="font-mono" value={s.responsePath} onChange={(e) => set({ responsePath: e.target.value })} />
          )}
        </Field>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-text-strong">Headers (optional)</legend>
          <p className="text-xs text-muted">For your own auth token, e.g. Authorization. Used for this run only, never saved.</p>
          {s.headers.map((h, i) => (
            <div key={h.id} className="flex gap-2">
              <Input
                aria-label={`Header ${i + 1} name`}
                placeholder="Authorization…"
                className="font-mono"
                value={h.key}
                onChange={(e) => set({ headers: s.headers.map((x) => (x.id === h.id ? { ...x, key: e.target.value } : x)) })}
              />
              <Input
                aria-label={`Header ${i + 1} value`}
                placeholder="Bearer …"
                type="password"
                autoComplete="off"
                className="font-mono"
                value={h.value}
                onChange={(e) => set({ headers: s.headers.map((x) => (x.id === h.id ? { ...x, value: e.target.value } : x)) })}
              />
              <Button variant="ghost" aria-label={`Remove header ${i + 1}`} onClick={() => set({ headers: s.headers.filter((x) => x.id !== h.id) })}>
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </div>
          ))}
          <Button variant="ghost" size="sm" icon={<Plus className="size-4" aria-hidden />} onClick={() => set({ headers: [...s.headers, { id: newId('h'), key: '', value: '' }] })}>
            Add header
          </Button>
        </fieldset>

        {testing && (
          <Callout title="Waking up your AI…">
            <p>If it's on free hosting it may take up to a minute to answer the first call.</p>
          </Callout>
        )}
        {apiError && <Callout tone="bad" title="Test failed">{apiError}</Callout>}
        {c && !testing && (c.ok ? (
          <Callout tone="good" title={`Connected · answered in ${fmtMs(c.latency_ms)}`}>
            <p className="text-muted">We asked: “{c.question}”</p>
            <p className="rounded border border-border bg-bg px-3 py-2 text-text-strong">{c.answer}</p>
          </Callout>
        ) : (
          <Callout tone="bad" title="Your AI didn't give a usable answer">
            <p>{c.error}</p>
          </Callout>
        ))}

        <StepNav>
          <Button variant="secondary" loading={testing} icon={<Plug className="size-4" aria-hidden />} onClick={runTest}>
            Test connection
          </Button>
          <Button disabled={!c?.ok} onClick={() => go(1)} title={c?.ok ? undefined : 'Test the connection first'}>
            Continue
          </Button>
        </StepNav>
      </div>
    </Card>
  )
}
