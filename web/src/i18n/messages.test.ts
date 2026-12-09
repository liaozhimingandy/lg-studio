import { describe, expect, test } from 'vitest'
import { messages } from './messages'

/** A half-translated UI is a bug; this keeps the two tables in step. */
describe('message tables', () => {
  test('every key has copy in both languages', () => {
    const en = Object.keys(messages.en)
    expect(Object.keys(messages.zh)).toEqual(en)
    for (const key of en) {
      expect(messages.zh[key as keyof typeof messages.zh]).toBeTruthy()
    }
  })

  test('placeholders match across languages, or a value would render as {n}', () => {
    const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    for (const [key, en] of Object.entries(messages.en)) {
      const zh = messages.zh[key as keyof typeof messages.zh]
      expect(placeholders(zh)).toEqual(placeholders(en))
    }
  })
})
