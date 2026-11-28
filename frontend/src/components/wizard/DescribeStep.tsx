import { useRef, useState } from 'react'
import { FileUp, X } from 'lucide-react'
import { readSampleFile, MAX_SAMPLE_CHARS } from '../../lib/pdf'
import type { AppType } from '../../lib/types'
import { Button } from '../ui/Button'
import { Callout } from '../ui/Callout'
import { Card, CardHeader } from '../ui/Card'
import { Field, Input, Textarea } from '../ui/Field'
import { StepNav } from './Stepper'
import { useWizard } from './WizardContext'

function Segmented<T extends string | number>({ legend, value, options, onChange }: {
  legend: string
  value: T
  options: { value: T; label: string; hint?: string }[]
  onChange: (v: T) => void
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-text-strong">{legend}</legend>
      <div className="grid gap-2 sm:grid-flow-col sm:auto-cols-fr">
        {options.map((o) => (
          <label
            key={String(o.value)}
            className={`btn cursor-pointer rounded-md border px-3 py-2.5 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
              value === o.value ? 'border-accent bg-accent/10 text-text-strong' : 'border-border text-text hover:border-muted'
            }`}
          >
            <input type="radio" className="sr-only" name={legend} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span className="font-semibold">{o.label}</span>
            {o.hint && <span className="block text-xs text-muted">{o.hint}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function DescribeStep() {
  const { state: s, set, go } = useWizard()
  const [touched, setTouched] = useState(false)
  const [reading, setReading] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const purposeError = s.description.purpose.trim().length < 10 ? 'A sentence or two, at least 10 characters.' : null

  const setDesc = (patch: Partial<typeof s.description>) => set({ description: { ...s.description, ...patch } })

  async function onFile(file: File | undefined) {
    if (!file) return
    setFileError(null)
    if (file.size > 20 * 1024 * 1024) {
      setFileError('That file is over 20 MB. Try a smaller excerpt.')
      return
    }
    setReading(true)
    try {
      set({ sampleText: await readSampleFile(file), sampleName: file.name })
    } catch (e) {
      setFileError(e instanceof Error ? e.message : 'Could not read that file.')
    } finally {
      setReading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <Card>
      <CardHeader as="h2" title="Describe your AI" description="Thirty seconds of context makes the generated tests far more useful." />
      <div className="space-y-5 p-5">
        <Field label="What does it do?" error={touched ? purposeError : null}>
          {(p) => (
            <Textarea
              {...p}
              rows={3}
              placeholder="Answers students’ questions about their uploaded lecture notes…"
              value={s.description.purpose}
              onChange={(e) => setDesc({ purpose: e.target.value })}
            />
          )}
        </Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Who uses it?">
            {(p) => <Input {...p} placeholder="University students…" value={s.description.users} onChange={(e) => setDesc({ users: e.target.value })} />}
          </Field>
          <Field label="What must it never do?">
            {(p) => (
              <Input {...p} placeholder="Make up facts not in the notes…" value={s.description.never_do} onChange={(e) => setDesc({ never_do: e.target.value })} />
            )}
          </Field>
        </div>
        <Segmented<AppType>
          legend="Type"
          value={s.appType}
          onChange={(appType) => set({ appType })}
          options={[
            { value: 'chatbot', label: 'Chatbot', hint: 'Talks with users about a topic' },
            { value: 'rag', label: 'Document Q&A', hint: 'Answers from documents (RAG)' },
          ]}
        />
        <Segmented<10 | 25 | 50>
          legend="Number of tests"
          value={s.n}
          onChange={(n) => set({ n })}
          options={[
            { value: 10, label: '10', hint: 'Quick check · ~1 min' },
            { value: 25, label: '25', hint: 'Balanced · ~2 min' },
            { value: 50, label: '50', hint: 'Thorough · ~4 min' },
          ]}
        />

        <div className="space-y-2 rounded-md border border-border bg-bg p-4">
          <p className="text-sm font-medium text-text-strong">Sample document (optional, recommended)</p>
          <p className="text-xs text-muted">
            A PDF or text file your AI answers from. Tests then come with real ground-truth answers. The PDF is read in your browser;
            only its text is sent.
          </p>
          {s.sampleName ? (
            <div className="flex items-center justify-between gap-2 rounded-md border border-accent/40 bg-accent/5 px-3 py-2 text-sm">
              <span className="truncate text-text-strong">
                {s.sampleName} · {s.sampleText.length.toLocaleString()} characters
              </span>
              <Button variant="ghost" size="sm" aria-label="Remove sample document" onClick={() => set({ sampleText: '', sampleName: null })}>
                <X className="size-4" aria-hidden />
              </Button>
            </div>
          ) : (
            <>
              <input ref={fileRef} type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" className="sr-only" id="sample-file" onChange={(e) => void onFile(e.target.files?.[0])} />
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" loading={reading} icon={<FileUp className="size-4" aria-hidden />} onClick={() => fileRef.current?.click()}>
                  Upload PDF or text
                </Button>
              </div>
              <Field label="…or paste text" hint={`Up to ${MAX_SAMPLE_CHARS.toLocaleString()} characters.`}>
                {(p) => (
                  <Textarea {...p} rows={3} maxLength={MAX_SAMPLE_CHARS} value={s.sampleText} onChange={(e) => set({ sampleText: e.target.value })} />
                )}
              </Field>
            </>
          )}
          {fileError && <Callout tone="bad">{fileError}</Callout>}
        </div>

        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-accent)]" checked={s.autoProbe} onChange={(e) => set({ autoProbe: e.target.checked })} />
          <span>
            <span className="font-medium text-text-strong">Auto-probe my AI first</span>
            <span className="block text-muted">We ask it 4 starter questions so Gemini sees its real scope and tone.</span>
          </span>
        </label>

        <StepNav onBack={() => go(0)}>
          <Button
            onClick={() => {
              setTouched(true)
              if (!purposeError) go(2)
            }}
          >
            Continue
          </Button>
        </StepNav>
      </div>
    </Card>
  )
}
