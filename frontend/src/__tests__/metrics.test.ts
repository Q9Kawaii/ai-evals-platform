import { describe, expect, it } from 'vitest'
import { fmtDelta, fmtMs, fmtPct, radarData, tone } from '../lib/metrics'

describe('metrics helpers', () => {
  it('tones respect inverted metrics', () => {
    expect(tone(90)).toBe('good')
    expect(tone(10, true)).toBe('good')
    expect(tone(65)).toBe('warn')
    expect(tone(null)).toBe('none')
  })
  it('formats', () => {
    expect(fmtPct(66.6)).toBe('67%')
    expect(fmtMs(1500)).toBe('1.5 s')
    expect(fmtMs(null)).toBe('—')
  })
  it('radar inverts lower-is-better metrics and skips missing ones', () => {
    const d = radarData({ accuracy: 80, hallucination_rate: 30, groundedness: null })
    expect(d).toEqual([
      { metric: 'Accuracy', value: 80 },
      { metric: 'Hallucination', value: 70 },
    ])
  })
})

describe('fmtDelta', () => {
  it('adds a unit to latency changes', () => {
    expect(fmtDelta(1116, 1547, 'ms')?.text).toBe('+431 ms')
    expect(fmtDelta(2000, 500, 'ms')?.text).toBe('−1.5 s')
  })
  it('uses points for percentages and plain numbers for the score', () => {
    expect(fmtDelta(85, 82.5, 'pts')?.text).toBe('−3 pts')
    expect(fmtDelta(83, 99, 'score')?.text).toBe('+16')
  })
  it('says No change for tiny or zero differences', () => {
    expect(fmtDelta(90, 90, 'pts')).toEqual({ d: 0, text: 'No change' })
  })
  it('returns null when a side is missing', () => {
    expect(fmtDelta(null, 5, 'pts')).toBeNull()
  })
})
