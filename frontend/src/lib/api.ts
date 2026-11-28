import type {
  AppType,
  ConnectionTestResult,
  Description,
  ProbePair,
  Run,
  RunStatus,
  TargetConfig,
  TestCase,
} from './types'

export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

type Init = RequestInit & { geminiKey?: string; token?: string | null }

export async function apiFetch<T>(path: string, init: Init = {}): Promise<T> {
  const { geminiKey, token, headers, ...rest } = init
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...rest,
      headers: {
        'Content-Type': 'application/json',
        ...(geminiKey ? { 'X-Gemini-Key': geminiKey } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(headers ?? {}),
      },
    })
  } catch {
    throw new ApiError('Could not reach the EvalLens server. It may still be waking up.', 0)
  }
  if (!res.ok) {
    let detail = res.statusText
    try {
      const body = await res.json()
      detail = typeof body.detail === 'string' ? body.detail : friendlyValidation(body.detail)
    } catch {
      /* non-JSON error body */
    }
    if (res.status === 429) detail = 'Too many requests. Wait a minute and try again.'
    throw new ApiError(detail || `Request failed (${res.status})`, res.status)
  }
  return res.json() as Promise<T>
}

function friendlyValidation(detail: unknown): string {
  if (Array.isArray(detail) && detail.length) {
    const first = detail[0] as { loc?: unknown[]; msg?: string }
    const field = first.loc?.slice(1).join('.') ?? 'input'
    return `${field}: ${first.msg ?? 'invalid value'}`
  }
  return JSON.stringify(detail)
}

const post = <T>(path: string, body: unknown, init: Init = {}) =>
  apiFetch<T>(path, { method: 'POST', body: JSON.stringify(body), ...init })

export const getHealth = () => apiFetch<{ status: string }>('/health')

export const testConnection = (target: TargetConfig) =>
  post<ConnectionTestResult>('/connection/test', target)

export const probe = (target: TargetConfig, n = 4) =>
  post<{ pairs: ProbePair[] }>('/probe', { target, n })

export const testGeminiKey = (geminiKey: string) =>
  post<{ ok: boolean; model: string; error: string | null }>('/gemini/test-key', {}, { geminiKey })

export interface GenerateBody {
  description: Description
  app_type: AppType
  n: 10 | 25 | 50
  sample_text?: string | null
  probe?: ProbePair[] | null
}

export const generateTests = (body: GenerateBody, geminiKey: string) =>
  post<{ tests: TestCase[]; model: string }>('/tests/generate', body, { geminiKey })

export interface CreateRunBody {
  target: TargetConfig
  tests: TestCase[]
  app_type: AppType
  label?: string | null
  description?: Description | null
  max_rpm?: number | null
}

export const createRun = (body: CreateRunBody, geminiKey: string, token?: string | null) =>
  post<{ run_id: string; total: number }>('/runs', body, { geminiKey, token })

export const getRunStatus = (id: string) => apiFetch<RunStatus>(`/runs/${encodeURIComponent(id)}/status`)
export const getRun = (id: string) => apiFetch<Run>(`/runs/${encodeURIComponent(id)}`)
export const getDemo = () => apiFetch<Run>('/demo')

/* ---- accounts (Phase 5) ---- */
export interface AppSummary {
  id: string
  name: string
  url: string
  app_type: AppType
  run_count: number
  last_run_at: string | null
  last_score: number | null
}

export interface RunSummary {
  id: string
  app_id: string
  label: string | null
  overall_score: number | null
  metrics: Run['metrics']
  created_at: string
  shared: boolean
}

export const getRunAuthed = (id: string, token?: string | null) =>
  apiFetch<Run>(`/runs/${encodeURIComponent(id)}`, { token })
export const saveRun = (id: string, token: string) =>
  apiFetch<Run>(`/runs/${encodeURIComponent(id)}/save`, { method: 'POST', token })
export const listApps = (token: string) => apiFetch<AppSummary[]>('/history/apps', { token })
export const listRuns = (appId: string, token: string) =>
  apiFetch<RunSummary[]>(`/history/apps/${encodeURIComponent(appId)}/runs`, { token })
export const setShare = (runId: string, enabled: boolean, token: string) =>
  apiFetch<{ share_token: string | null }>(`/runs/${encodeURIComponent(runId)}/share`, {
    method: enabled ? 'POST' : 'DELETE',
    token,
  })
export const getShared = (token: string) => apiFetch<Run>(`/share/${encodeURIComponent(token)}`)
