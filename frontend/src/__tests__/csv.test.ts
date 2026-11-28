import { describe, expect, it } from 'vitest'
import { csvCell, toCsv } from '../lib/csv'
import type { ResultRow } from '../lib/types'

describe('csv', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('two\nlines')).toBe('"two\nlines"')
  })
  it('neutralises spreadsheet formulas', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`)
    expect(csvCell('+1')).toBe("'+1")
    expect(csvCell('@cmd')).toBe("'@cmd")
  })
  it('writes header + one line per row', () => {
    const row = { test_id: 't1', question: 'Q', expected_answer: 'E', category: 'factual', passed: true } as ResultRow
    const out = toCsv([row]).trim().split('\r\n')
    expect(out).toHaveLength(2)
    expect(out[0].startsWith('test_id,category,question')).toBe(true)
    expect(out[1].startsWith('t1,factual,Q,E,,true')).toBe(true)
  })
})
