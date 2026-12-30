import { describe, expect, it } from 'vitest'
import { hasSameRowProps } from './sameRow'

const state = { status: 'downloading' }
const base = { row: 'a', compact: true, states: { a: state, b: state }, rates: { a: 1 } }

describe('hasSameRowProps', () => {
  it('ignores progress that belongs to other rows', () => {
    const next = { ...base, states: { a: state, b: { status: 'done' } }, rates: { a: 1, b: 2 } }
    expect(hasSameRowProps(base, next, ['a'])).toBe(true)
  })

  it('notices progress on its own files', () => {
    const next = { ...base, states: { ...base.states, a: { status: 'done' } } }
    expect(hasSameRowProps(base, next, ['a'])).toBe(false)
    expect(hasSameRowProps(base, { ...base, rates: { a: 2 } }, ['a'])).toBe(false)
  })

  it('notices any other changed prop', () => {
    expect(hasSameRowProps(base, { ...base, compact: false }, ['a'])).toBe(false)
  })
})
