import { describe, expect, test } from 'vitest'
import { failureMessage } from './useThreads'
import { initialRunState, runReducer } from './runReducer'

describe('turning a failed task into a message', () => {
  test('strips the python repr down to the sentence', () => {
    expect(failureMessage("ValueError('用户创作需求不能为空')")).toBe('用户创作需求不能为空')
  })

  test('reads the message out of an object payload', () => {
    expect(failureMessage({ message: 'pool timed out' })).toBe('pool timed out')
  })

  test('no error means nothing to show', () => {
    expect(failureMessage(null)).toBeNull()
    expect(failureMessage(undefined)).toBeNull()
  })
})

describe('hydrating a thread that failed', () => {
  test('the failing node is marked error, not queued', () => {
    const state = runReducer(initialRunState, {
      type: 'hydrate',
      values: {},
      interrupt: null,
      next: ['planning'],
      ran: [],
      threadStatus: 'error',
      failed: ['planning'],
    })
    expect(state.statuses.planning).toBe('error')
    // A failed thread keeps `next` populated, which must not read as "paused".
    expect(state.status).not.toBe('interrupted')
  })

  test('failure wins over having run', () => {
    const state = runReducer(initialRunState, {
      type: 'hydrate',
      values: {},
      interrupt: null,
      next: [],
      ran: ['polish'],
      threadStatus: 'error',
      failed: ['polish'],
    })
    expect(state.statuses.polish).toBe('error')
  })
})
