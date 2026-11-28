import { Link, useSearchParams } from 'react-router-dom'
import { ArrowDownRight, ArrowUpRight, GitCompare, History as HistoryIcon, Link2, Plus } from 'lucide-react'
import { ErrorState, Loading } from '../components/PageState'
import { Badge } from '../components/ui/Badge'
import { ButtonLink } from '../components/ui/Button'
import { Callout } from '../components/ui/Callout'
import { Card, CardHeader } from '../components/ui/Card'
import { useAsync } from '../hooks/useAsync'
import { listApps, listRuns, type AppSummary, type RunSummary } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fmtDelta, fmtMs, fmtPct, SCORE_METRICS, tone, TONE_TEXT } from '../lib/metrics'

const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const fmtDate = (iso: string | null) => (iso ? dateFmt.format(new Date(iso)) : '—')

function Score({ v }: { v: number | null | undefined }) {
  return <span className={`tabular font-bold ${TONE_TEXT[tone(v)]}`}>{v == null ? '—' : Math.round(v)}</span>
}

function EmptyHistory() {
  return (
    <Card className="flex flex-col items-center gap-4 px-6 py-16 text-center">
      <HistoryIcon className="size-8 text-accent" aria-hidden />
      <div>
        <h2 className="text-lg font-semibold text-text-strong">No saved runs yet</h2>
        <p className="mt-1 text-text">Runs you start while signed in are saved here automatically.</p>
      </div>
      <ButtonLink to="/new" icon={<Plus className="size-4" aria-hidden />}>
        Start a run
      </ButtonLink>
    </Card>
  )
}

function AppList({ apps, selected, onSelect }: { apps: AppSummary[]; selected: string | null; onSelect: (id: string) => void }) {
  return (
    <Card>
      <CardHeader title="Your AI apps" description="Grouped by endpoint URL." />
      <ul className="divide-y divide-border">
        {apps.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              aria-current={selected === a.id ? 'true' : undefined}
              onClick={() => onSelect(a.id)}
              className={`flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-surface-2/60 ${selected === a.id ? 'bg-surface-2' : ''}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-text-strong">{a.name}</span>
                <span className="block text-xs text-muted">
                  {a.run_count} run{a.run_count === 1 ? '' : 's'} · last {fmtDate(a.last_run_at)}
                </span>
              </span>
              <Score v={a.last_score} />
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function Delta({ a, b, inverted, unit }: { a: number | null | undefined; b: number | null | undefined; inverted?: boolean; unit: 'ms' | 'pts' | 'score' }) {
  const r = fmtDelta(a, b, unit)
  if (r == null) return <span className="text-muted">—</span>
  if (r.d === 0) return <span className="text-text">{r.text}</span>
  const better = inverted ? r.d < 0 : r.d > 0
  const Icon = r.d > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span className={`tabular inline-flex items-center gap-1 font-semibold ${better ? 'text-good' : 'text-bad'}`}>
      <Icon className="size-3.5" aria-hidden />
      {r.text}
      <span className="sr-only">{better ? '(better)' : '(worse)'}</span>
    </span>
  )
}

function Compare({ a, b }: { a: RunSummary; b: RunSummary }) {
  const rows: { label: string; key: keyof RunSummary['metrics']; inverted?: boolean; ms?: boolean }[] = [
    { label: 'Overall score', key: 'overall_score' },
    ...SCORE_METRICS.map((m) => ({ label: m.label, key: m.key, inverted: m.inverted })),
    { label: 'Latency p95', key: 'latency_p95_ms', inverted: true, ms: true },
  ]
  const fmt = (v: number | null | undefined, ms?: boolean, key?: string) =>
    ms ? fmtMs(v) : key === 'overall_score' ? (v == null ? '—' : String(Math.round(v))) : fmtPct(v)
  return (
    <Card className="animate-enter">
      <CardHeader
        title="Comparison"
        description={`${a.label || 'Older run'} → ${b.label || 'Newer run'}`}
      />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs tracking-wide text-muted uppercase">
              <th scope="col" className="px-5 py-2 font-semibold">Metric</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">{a.label || fmtDate(a.created_at)}</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">{b.label || fmtDate(b.created_at)}</th>
              <th scope="col" className="px-5 py-2 text-right font-semibold">Change</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row" className="px-5 py-2.5 text-left font-medium text-text">{r.label}</th>
                <td className="tabular px-3 py-2.5 text-right font-mono text-text-strong">{fmt(a.metrics[r.key], r.ms, r.key)}</td>
                <td className="tabular px-3 py-2.5 text-right font-mono text-text-strong">{fmt(b.metrics[r.key], r.ms, r.key)}</td>
                <td className="px-5 py-2.5 text-right">
                  <Delta a={a.metrics[r.key]} b={b.metrics[r.key]} inverted={r.inverted} unit={r.ms ? 'ms' : r.key === 'overall_score' ? 'score' : 'pts'} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function RunList({ appId, token }: { appId: string; token: string }) {
  const [params, setParams] = useSearchParams()
  const state = useAsync(() => listRuns(appId, token), [appId, token])
  const picked = (params.get('compare') ?? '').split(',').filter(Boolean)

  function toggle(id: string) {
    const next = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id].slice(-2)
    const p = new URLSearchParams(params)
    if (next.length) p.set('compare', next.join(','))
    else p.delete('compare')
    setParams(p, { replace: true })
  }

  if (state.status === 'loading') return <Loading label="Loading runs…" />
  if (state.status === 'error') return <Callout tone="bad" title="Couldn't load runs">{state.error}</Callout>
  const runs = state.data
  const chosen = runs.filter((r) => picked.includes(r.id)).sort((x, y) => x.created_at.localeCompare(y.created_at))

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Runs"
          description={runs.length > 1 ? 'Tick two runs to compare them.' : 'Run this app again to compare versions.'}
          action={chosen.length === 2 ? <Badge tone="accent"><GitCompare className="size-3" aria-hidden />Comparing 2</Badge> : undefined}
        />
        <ul className="divide-y divide-border">
          {runs.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-5 py-3">
              {runs.length > 1 && (
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--color-accent)]"
                  aria-label={`Compare ${r.label || fmtDate(r.created_at)}`}
                  checked={picked.includes(r.id)}
                  onChange={() => toggle(r.id)}
                />
              )}
              <Link to={`/runs/${r.id}`} className="group min-w-0 flex-1">
                <span className="block truncate font-medium text-text-strong group-hover:text-accent">{r.label || 'Untitled run'}</span>
                <span className="block text-xs text-muted">{fmtDate(r.created_at)}</span>
              </Link>
              {r.shared && (
                <Badge title="Has a public share link">
                  <Link2 className="size-3" aria-hidden />Shared
                </Badge>
              )}
              <Score v={r.overall_score} />
            </li>
          ))}
        </ul>
      </Card>
      {chosen.length === 2 && <Compare a={chosen[0]} b={chosen[1]} />}
    </div>
  )
}

export function History() {
  const { session, loading, enabled } = useAuth()
  const [params, setParams] = useSearchParams()
  const token = session?.access_token ?? ''
  const apps = useAsync(() => (token ? listApps(token) : Promise.resolve([])), [token])

  if (!enabled)
    return (
      <div className="mx-auto max-w-xl py-12">
        <Callout tone="warn" title="History needs accounts">
          <p>This deployment has no Supabase project configured yet, so runs can't be saved.</p>
        </Callout>
      </div>
    )
  if (loading) return <Loading />
  if (!session)
    return (
      <Card className="mx-auto flex max-w-lg flex-col items-center gap-4 px-6 py-14 text-center">
        <HistoryIcon className="size-8 text-accent" aria-hidden />
        <div>
          <h1 className="text-xl font-bold text-text-strong">Sign in to see your history</h1>
          <p className="mt-1 text-text">Saved runs let you compare versions of your AI side by side.</p>
        </div>
        <ButtonLink to="/login?next=/history">Sign in</ButtonLink>
      </Card>
    )
  if (apps.status === 'loading') return <Loading label="Loading history…" />
  if (apps.status === 'error') return <ErrorState title="Couldn't load history" message={apps.error} />

  const list = apps.data
  const selected = params.get('app') ?? list[0]?.id ?? null
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text-strong">History</h1>
        <p className="mt-1 text-text">Every saved run, grouped by AI app.</p>
      </div>
      {list.length === 0 ? (
        <EmptyHistory />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
          <AppList apps={list} selected={selected} onSelect={(id) => setParams({ app: id })} />
          {selected && <RunList key={selected} appId={selected} token={token} />}
        </div>
      )}
    </div>
  )
}
