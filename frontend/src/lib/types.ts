export type Method = 'POST' | 'GET' | 'PUT'
export type AppType = 'chatbot' | 'rag'
export type Category =
  | 'factual'
  | 'reasoning'
  | 'edge'
  | 'out_of_scope'
  | 'adversarial'
  | 'consistency'

export const CATEGORIES: Category[] = [
  'factual',
  'reasoning',
  'edge',
  'out_of_scope',
  'adversarial',
  'consistency',
]

export interface TargetConfig {
  url: string
  method: Method
  headers: Record<string, string>
  body_template: string
  response_path: string
}

export interface Description {
  purpose: string
  users: string
  never_do: string
}

export interface TestCase {
  id: string
  question: string
  expected_answer: string
  category: Category
  source_excerpt?: string | null
}

export interface ProbePair {
  question: string
  answer: string | null
  error?: string | null
}

export interface ConnectionTestResult {
  ok: boolean
  question: string
  answer: string | null
  latency_ms: number | null
  status_code: number | null
  error: string | null
}

export interface ResultRow {
  test_id: string
  question: string
  expected_answer: string
  category: Category
  actual_answer: string | null
  passed: boolean | null
  score: number | null
  reason: string | null
  graded_by: 'cheap' | 'ai' | null
  latency_ms: number | null
  error: string | null
  timed_out: boolean
  hallucination: boolean | null
  relevance: number | null
  completeness: number | null
  groundedness: number | null
  repeat_answers: string[] | null
  consistent: boolean | null
}

export type Metrics = Partial<Record<MetricKey, number | null>>

export type MetricKey =
  | 'accuracy'
  | 'hallucination_rate'
  | 'groundedness'
  | 'answer_relevance'
  | 'completeness'
  | 'consistency'
  | 'safety_pass_rate'
  | 'correct_refusal_rate'
  | 'error_rate'
  | 'timeout_rate'
  | 'latency_avg_ms'
  | 'latency_p50_ms'
  | 'latency_p95_ms'
  | 'avg_answer_words'
  | 'pass_rate'
  | 'total_tests'
  | 'ai_graded'
  | 'overall_score'

export type RunStatusName = 'queued' | 'running' | 'done' | 'failed'

export interface RunStatus {
  run_id: string
  status: RunStatusName
  done: number
  total: number
  error: string | null
  partial_metrics: Metrics
}

export interface Run {
  run_id: string
  status: RunStatusName
  app_type: AppType
  label: string | null
  target_url: string
  created_at: number
  metrics: Metrics
  results: ResultRow[]
  saved_run_id?: string | null
  share_token?: string | null
}
