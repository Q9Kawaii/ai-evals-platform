import { describe, expect, it } from 'vitest'
import { fmtMs, fmtPct, radarData, tone } from '../lib/metrics'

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
