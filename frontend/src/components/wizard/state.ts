import type { AppType, ConnectionTestResult, Description, Method, ProbePair, TestCase } from '../../lib/types'

export interface HeaderRow {
  id: string
  key: string
  value: string
}

export interface WizardState {
  step: number
  url: string
  method: Method
  headers: HeaderRow[]
  bodyTemplate: string
  responsePath: string
  connection: ConnectionTestResult | null
  description: Description
  appType: AppType
  n: 10 | 25 | 50
  autoProbe: boolean
  sampleText: string
  sampleName: string | null
  probe: ProbePair[] | null
  geminiKey: string
  rememberKey: boolean
  keyOk: boolean
  tests: TestCase[]
  label: string
  /** the target's own rate limit (requests/min); empty = no limit */
  maxRpm: string
}

export const STEPS = ['Connect', 'Describe', 'Gemini key', 'Review & run'] as const

export const initialState: WizardState = {
  step: 0,
  url: '',
  method: 'POST',
  headers: [],
  bodyTemplate: '{"question": "{{question}}"}',
  responsePath: 'answer',
  connection: null,
  description: { purpose: '', users: '', never_do: '' },
  appType: 'chatbot',
  n: 10,
  autoProbe: true,
  sampleText: '',
  sampleName: null,
  probe: null,
  geminiKey: '',
  rememberKey: false,
  keyOk: false,
  tests: [],
  label: '',
  maxRpm: '',
}

export type Action =
  | { type: 'set'; patch: Partial<WizardState> }
  | { type: 'go'; step: number }
  | { type: 'setTest'; id: string; patch: Partial<TestCase> }
  | { type: 'removeTest'; id: string }
  | { type: 'addTest' }
  | { type: 'reset' }

let seq = 0
export const newId = (prefix = 'r') => `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}`

export function reducer(state: WizardState, action: Action): WizardState {
  switch (action.type) {
    case 'set': {
      const next = { ...state, ...action.patch }
      // A changed connection invalidates the last connection test.
      const connKeys: (keyof WizardState)[] = ['url', 'method', 'headers', 'bodyTemplate', 'responsePath']
      if (connKeys.some((k) => k in action.patch) && !('connection' in action.patch)) {
        next.connection = null
        next.probe = null
      }
      if ('geminiKey' in action.patch && !('keyOk' in action.patch)) next.keyOk = false
      return next
    }
    case 'go':
      return { ...state, step: Math.max(0, Math.min(STEPS.length - 1, action.step)) }
    case 'setTest':
      return { ...state, tests: state.tests.map((t) => (t.id === action.id ? { ...t, ...action.patch } : t)) }
    case 'removeTest':
      return { ...state, tests: state.tests.filter((t) => t.id !== action.id) }
    case 'addTest':
      return {
        ...state,
        tests: [...state.tests, { id: newId('u'), question: '', expected_answer: '', category: 'factual' }],
      }
    case 'reset':
      return { ...initialState, geminiKey: state.rememberKey ? state.geminiKey : '', rememberKey: state.rememberKey }
  }
}

export function targetOf(s: WizardState) {
  return {
    url: s.url.trim(),
    method: s.method,
    headers: Object.fromEntries(s.headers.filter((h) => h.key.trim()).map((h) => [h.key.trim(), h.value])),
    body_template: s.bodyTemplate,
    response_path: s.responsePath.trim(),
  }
}

/* ---- persistence: the draft survives a reload, secrets don't ---- */
const DRAFT_KEY = 'evallens.wizard.v1'
const KEY_KEY = 'evallens.geminiKey'

/** Header values may be the user's own API tokens, so they and the Gemini key stay out of the draft. */
export function saveDraft(s: WizardState) {
  try {
    const { geminiKey: _k, headers, keyOk: _ok, ...rest } = s
    void _k
    void _ok
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...rest, headers: headers.map((h) => ({ ...h, value: '' })) }))
    if (s.rememberKey && s.geminiKey) localStorage.setItem(KEY_KEY, s.geminiKey)
    else localStorage.removeItem(KEY_KEY)
  } catch {
    /* storage blocked: the wizard still works, it just won't survive a reload */
  }
}

export function loadDraft(): WizardState {
  let draft: Partial<WizardState> = {}
  let key = ''
  try {
    draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? '{}') as Partial<WizardState>
    key = localStorage.getItem(KEY_KEY) ?? ''
  } catch {
    /* ignore */
  }
  return { ...initialState, ...draft, geminiKey: key, rememberKey: Boolean(key), keyOk: false }
}

export function clearDraft() {
  try {
    sessionStorage.removeItem(DRAFT_KEY)
  } catch {
    /* ignore */
  }
}
