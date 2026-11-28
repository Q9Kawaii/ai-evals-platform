import { describe, expect, it } from 'vitest'
import { initialState, reducer, targetOf } from '../components/wizard/state'

const connected = { ...initialState, connection: { ok: true, question: 'q', answer: 'a', latency_ms: 1, status_code: 200, error: null } }

describe('wizard reducer', () => {
  it('changing the URL clears the last connection test', () => {
    const s = reducer(connected, { type: 'set', patch: { url: 'https://x.example/ask' } })
    expect(s.connection).toBeNull()
  })
  it('changing the description keeps the connection test', () => {
    const s = reducer(connected, { type: 'set', patch: { n: 25 } })
    expect(s.connection).not.toBeNull()
  })
  it('editing the key resets the key check', () => {
    const s = reducer({ ...initialState, keyOk: true }, { type: 'set', patch: { geminiKey: 'new' } })
    expect(s.keyOk).toBe(false)
  })
  it('adds, edits and removes tests', () => {
    let s = reducer(initialState, { type: 'addTest' })
    const id = s.tests[0].id
    s = reducer(s, { type: 'setTest', id, patch: { question: 'Hi?' } })
    expect(s.tests[0].question).toBe('Hi?')
    s = reducer(s, { type: 'removeTest', id })
    expect(s.tests).toHaveLength(0)
  })
  it('clamps step', () => {
    expect(reducer(initialState, { type: 'go', step: 99 }).step).toBe(3)
  })
  it('builds target config, dropping empty header names', () => {
    const t = targetOf({ ...initialState, url: ' https://a.example/x ', headers: [{ id: '1', key: 'Authorization', value: 'B' }, { id: '2', key: ' ', value: 'z' }] })
    expect(t.url).toBe('https://a.example/x')
    expect(t.headers).toEqual({ Authorization: 'B' })
  })
})
