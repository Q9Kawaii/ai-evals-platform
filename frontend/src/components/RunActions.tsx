import { Download, Plus } from 'lucide-react'
import type { Run } from '../lib/types'
import { toCsv } from '../lib/csv'
import { Button, ButtonLink } from './ui/Button'

export function downloadCsv(run: Run) {
  const blob = new Blob([toCsv(run.results)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `evallens-${(run.label || run.run_id).replace(/[^\w-]+/g, '_')}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Buttons on a finished run. Save/share are added once accounts are set up. */
export function RunActions({ run, extra }: { run: Run; extra?: React.ReactNode }) {
  return (
    <>
      {extra}
      <Button variant="secondary" size="sm" icon={<Download className="size-4" aria-hidden />} onClick={() => downloadCsv(run)}>
        Export CSV
      </Button>
      <ButtonLink to="/new" variant="ghost" size="sm" icon={<Plus className="size-4" aria-hidden />}>
        New run
      </ButtonLink>
    </>
  )
}
