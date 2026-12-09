import { describe, expect, test } from 'vitest'
import { diffValues } from './diff'

describe('checkpoint state diff', () => {
  test('reports added, changed and removed channels', () => {
    const before = { lyrics: 'draft one', music_plan: { bpm: 90 }, drop_me: true }
    const after = { lyrics: 'draft two', music_plan: { bpm: 90 }, new_key: 1 }

    expect(diffValues(before, after)).toEqual([
      { key: 'drop_me', kind: 'removed', before: true },
      { key: 'lyrics', kind: 'changed', before: 'draft one', after: 'draft two' },
      { key: 'new_key', kind: 'added', after: 1 },
    ])
  })

  test('nested values that only moved reference are still "unchanged"', () => {
    // Every checkpoint carries a fresh object graph; comparing identity would
    // claim every channel changed at every step and make the trace useless.
    const before = { music_plan: { bpm: 90, key: 'C' } }
    const after = { music_plan: { bpm: 90, key: 'C' } }
    expect(diffValues(before, after)).toEqual([])
  })

  test('the first checkpoint is all additions', () => {
    expect(diffValues(null, { user_input: 'x' })).toEqual([{ key: 'user_input', kind: 'added', after: 'x' }])
  })
})
