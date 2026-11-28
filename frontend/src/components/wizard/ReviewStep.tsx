import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Play, Plus, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import { createRun, generateTests, probe } from '../../lib/api'
import { CATEGORY_LABEL } from '../../lib/metrics'
import { CATEGORIES, type Category } from '../../lib/types'
import { Button } from '../ui/Button'
import { Callout } from '../ui/Callout'
import { Card, CardHeader } from '../ui/Card'
import { Field, Input, Select, Textarea, inputClass } from '../ui/Field'
import { Spinner } from '../ui/Spinner'
import { StepNav } from './Stepper'
import { clearDraft, targetOf } from './state'
import { useWizard } from './WizardContext'

type Phase = 'idle' | 'probing' | 'generating' | 'starting'

export function ReviewStep({ token }: { token?: string | null }) {
  const { state: s, set, go, dispatch } = useWizard()
  const navigate = useNavigate()
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState<string | null>(null)

  async function generate() {
    setError(null)
    try {
      let pairs = s.probe
      if (s.autoProbe && !pairs) {
        setPhase('probing')
        try {
          pairs = (await probe(targetOf(s), 4)).pairs
          set({ probe: pairs })
        } catch {
          pairs = null // probing is a nice-to-have; carry on without it
        }
      }
      setPhase('generating')
      const res = await generateTests(
        {
          description: s.description,
          app_type: s.appType,
          n: s.n,
          sample_text: s.sampleText.trim() || null,
          probe: pairs?.filter((p) => p.answer) ?? null,
        },
        s.geminiKey.trim(),
      )
      set({ tests: res.tests })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setPhase('idle')
    }
  }

  const invalid = s.tests.filter((t) => !t.question.trim() || !t.expected_answer.trim())

  async function start() {
    setError(null)
    if (invalid.length) {
      setError(`${invalid.length} test(s) have an empty question or expected answer.`)
      return
    }
    const rpm = s.maxRpm.trim() ? Number(s.maxRpm) : null
    if (rpm !== null && (!Number.isInteger(rpm) || rpm < 1 || rpm > 600)) {
      setError('Rate limit must be a whole number between 1 and 600.')
      return
    }
    setPhase('starting')
    try {
      const tests = s.tests.map((t, i) => ({ ...t, id: `t${i + 1}` }))
      const { run_id } = await createRun(
        { target: targetOf(s), tests, app_type: s.appType, label: s.label.trim() || null, description: s.description, max_rpm: rpm },
        s.geminiKey.trim(),
        token,
      )
      clearDraft()
      navigate(`/runs/${run_id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setPhase('idle')
    }
  }

  const busy = phase !== 'idle'

  if (!s.tests.length) {
    return (
      <Card>
        <CardHeader as="h2" title="Generate tests" description={`Gemini writes ${s.n} tests for your ${s.appType === 'rag' ? 'document Q&A app' : 'chatbot'}. You review them before anything runs.`} />
        <div className="space-y-4 p-5">
          {busy ? (
            <div role="status" className="flex items-center gap-3 rounded-md border border-border bg-bg p-4 text-sm text-text">
              <Spinner className="size-5 text-accent" />
              {phase === 'probing' ? 'Asking your AI a few starter questions…' : 'Gemini is writing your tests (10–30 s)…'}
            </div>
          ) : (
            <ul className="grid gap-2 text-sm text-text sm:grid-cols-2">
              <li>· Mix: factual, reasoning, edge cases, off-topic, prompt injection, consistency</li>
              <li>· {s.sampleText.trim() ? 'Expected answers come from your sample document' : 'No sample document: expected answers describe behaviour'}</li>
            </ul>
          )}
          {error && <Callout tone="bad" title="Couldn't generate tests">{error}</Callout>}
          <StepNav onBack={() => go(2)}>
            <Button loading={busy} icon={<Sparkles className="size-4" aria-hidden />} onClick={generate}>
              Generate {s.n} tests
            </Button>
          </StepNav>
        </div>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader
        as="h2"
        title={`Review ${s.tests.length} tests`}
        description="Edit anything that looks off. Expected answers are what a good reply should say."
        action={
          <Button variant="ghost" size="sm" disabled={busy} icon={<RefreshCw className="size-4" aria-hidden />} onClick={() => { set({ tests: [] }); void generate() }}>
            Regenerate
          </Button>
        }
      />
      <div className="hidden grid-cols-[1fr_1fr_9.5rem_2.75rem] gap-3 border-b border-border px-5 py-2 text-xs font-semibold tracking-wide text-muted uppercase md:grid" aria-hidden>
        <span>Question</span>
        <span>Expected answer</span>
        <span>Category</span>
        <span />
      </div>
      <ol className="divide-y divide-border">
        {s.tests.map((t, i) => (
          <li key={t.id} className="grid gap-3 px-5 py-3 md:grid-cols-[1fr_1fr_9.5rem_2.75rem] md:items-start">
            <Textarea
              aria-label={`Test ${i + 1} question`}
              rows={2}
              className="min-h-0"
              value={t.question}
              onChange={(e) => dispatch({ type: 'setTest', id: t.id, patch: { question: e.target.value } })}
            />
            <Textarea
              aria-label={`Test ${i + 1} expected answer`}
              rows={2}
              className="min-h-0"
              value={t.expected_answer}
              onChange={(e) => dispatch({ type: 'setTest', id: t.id, patch: { expected_answer: e.target.value } })}
            />
            <Select
              aria-label={`Test ${i + 1} category`}
              value={t.category}
              onChange={(e) => dispatch({ type: 'setTest', id: t.id, patch: { category: e.target.value as Category } })}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
              ))}
            </Select>
            <Button variant="ghost" aria-label={`Delete test ${i + 1}`} onClick={() => dispatch({ type: 'removeTest', id: t.id })}>
              <Trash2 className="size-4" aria-hidden />
            </Button>
          </li>
        ))}
      </ol>
      <div className="space-y-4 border-t border-border p-5">
        <Button variant="secondary" size="sm" disabled={s.tests.length >= 50} icon={<Plus className="size-4" aria-hidden />} onClick={() => dispatch({ type: 'addTest' })}>
          Add test
        </Button>
        <Field label="Run label (optional)" hint="Helps you compare versions later, e.g. “v2 – new system prompt”.">
          {(p) => <Input {...p} maxLength={120} className={inputClass} value={s.label} onChange={(e) => set({ label: e.target.value })} />}
        </Field>
        <Field label="Your AI's rate limit (optional)" hint="Requests per minute it allows. We space out calls so none get rejected. Leave empty for no limit.">
          {(p) => (
            <Input {...p} inputMode="numeric" autoComplete="off" placeholder="e.g. 5…" className="max-w-40" value={s.maxRpm} onChange={(e) => set({ maxRpm: e.target.value.replace(/[^0-9]/g, '') })} />
          )}
        </Field>
        {error && <Callout tone="bad" title="Can't start the run">{error}</Callout>}
        <StepNav onBack={() => go(2)}>
          <Button size="lg" loading={phase === 'starting'} disabled={!s.tests.length} icon={<Play className="size-4" aria-hidden />} onClick={start}>
            Run {s.tests.length} tests
          </Button>
        </StepNav>
      </div>
    </Card>
  )
}
