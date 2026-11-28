import { useState } from 'react'
import { ExternalLink, KeyRound, ShieldCheck } from 'lucide-react'
import { testGeminiKey } from '../../lib/api'
import { Button } from '../ui/Button'
import { Callout } from '../ui/Callout'
import { Card, CardHeader } from '../ui/Card'
import { Field, Input } from '../ui/Field'
import { StepNav } from './Stepper'
import { useWizard } from './WizardContext'

const AI_STUDIO = 'https://aistudio.google.com/app/apikey'

export function KeyStep() {
  const { state: s, set, go } = useWizard()
  const [testing, setTesting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function runTest() {
    setTesting(true)
    setError(null)
    try {
      const r = await testGeminiKey(s.geminiKey.trim())
      if (r.ok) set({ keyOk: true })
      else setError(r.error ?? 'That key did not work.')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <section aria-labelledby="why-key" className="rounded-lg border border-border bg-surface p-5">
          <h3 id="why-key" className="flex items-center gap-2 font-semibold text-text-strong">
            <ShieldCheck className="size-5 text-accent" aria-hidden />
            Why bring your own key?
          </h3>
          <ul className="mt-3 space-y-2 text-sm text-text">
            <li>It keeps EvalLens free to use: Gemini's free tier covers a run easily.</li>
            <li>Your key is used only for your run. It is never saved on our servers or written to logs.</li>
            <li>It travels in a request header over HTTPS, and you can delete it in Google AI Studio any time.</li>
          </ul>
        </section>
        <section aria-labelledby="get-key" className="rounded-lg border border-border bg-surface p-5">
          <h3 id="get-key" className="flex items-center gap-2 font-semibold text-text-strong">
            <KeyRound className="size-5 text-accent" aria-hidden />
            Get a free Gemini key in 1 minute
          </h3>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-text marker:font-semibold marker:text-accent">
            <li>Open Google AI Studio and sign in with Google.</li>
            <li>Click <strong className="text-text-strong">Get API key</strong>, then <strong className="text-text-strong">Create API key</strong>.</li>
            <li>Copy the key and paste it below.</li>
          </ol>
          <a
            href={AI_STUDIO}
            target="_blank"
            rel="noreferrer"
            className="btn mt-4 inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface-2 px-3 text-sm font-medium text-text-strong hover:border-accent"
          >
            Open Google AI Studio
            <ExternalLink className="size-3.5" aria-hidden />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </section>
      </div>

      <Card>
        <CardHeader as="h2" title="Your Gemini key" description="Used to write the tests and to judge answers the rules can't decide." />
        <div className="space-y-4 p-5">
          <Field label="Gemini API key">
            {(p) => (
              <Input
                {...p}
                type="password"
                autoComplete="off"
                spellCheck={false}
                className="font-mono"
                placeholder="Paste your key…"
                value={s.geminiKey}
                onChange={(e) => set({ geminiKey: e.target.value })}
              />
            )}
          </Field>
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-accent)]" checked={s.rememberKey} onChange={(e) => set({ rememberKey: e.target.checked })} />
            <span>
              <span className="font-medium text-text-strong">Remember on this device</span>
              <span className="block text-muted">Stored in this browser only. Leave off on shared computers.</span>
            </span>
          </label>
          {s.keyOk && <Callout tone="good" title="Key works">Gemini answered. You're ready to generate tests.</Callout>}
          {error && <Callout tone="bad" title="Key check failed">{error}</Callout>}
          <StepNav onBack={() => go(1)}>
            <Button variant="secondary" loading={testing} disabled={!s.geminiKey.trim()} onClick={runTest}>
              Test key
            </Button>
            <Button disabled={!s.keyOk} onClick={() => go(3)} title={s.keyOk ? undefined : 'Test the key first'}>
              Continue
            </Button>
          </StepNav>
        </div>
      </Card>
    </div>
  )
}
