import { describe, expect, test, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { failureMessage, useThreads } from './useThreads'
import { initialRunState, runReducer } from './runReducer'

const mocks = vi.hoisted(() => ({
  api: {
    searchThreads: vi.fn(),
    threadState: vi.fn(),
    threadHistory: vi.fn(),
    threadRuns: vi.fn(),
    deleteThread: vi.fn(),
    createThread: vi.fn(),
  },
}))

vi.mock('../api/client', () => ({ api: mocks.api }))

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

describe('deleting a thread', () => {
  const connection = { url: 'http://lg.example.test' }

  const seed = () => {
    mocks.api.searchThreads.mockResolvedValue([
      {
        thread_id: 'thread-a',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        metadata: {},
        status: 'idle',
      },
    ])
    mocks.api.threadState.mockResolvedValue({
      values: { topic: 'a' },
      next: [],
      tasks: [],
      created_at: null,
      checkpoint: { checkpoint_id: 'cp-a', thread_id: 'thread-a', checkpoint_ns: '' },
      parent_checkpoint: null,
      interrupts: [],
    })
    mocks.api.threadHistory.mockResolvedValue([])
    mocks.api.threadRuns.mockResolvedValue([{ run_id: 'run-a', status: 'success' }])
    mocks.api.deleteThread.mockResolvedValue(undefined)
  }

  test('the deleted thread stops being shown anywhere', async () => {
    seed()
    const { result } = renderHook(() => useThreads(connection, 'graph-a'))

    await waitFor(() => expect(result.current.threads).toHaveLength(1))
    act(() => result.current.selectThread('thread-a'))
    await waitFor(() => expect(result.current.state?.values).toEqual({ topic: 'a' }))
    expect(result.current.runs).toHaveLength(1)

    await act(async () => {
      await result.current.deleteThread('thread-a')
    })

    // The inspector reads these directly; leaving them behind was the bug --
    // the run history of a deleted thread kept showing under an empty selection.
    expect(result.current.threadId).toBeNull()
    expect(result.current.state).toBeNull()
    expect(result.current.history).toEqual([])
    expect(result.current.runs).toEqual([])
    expect(result.current.failures).toEqual({})
    expect(result.current.nodesThatRan).toEqual([])
  })

  test('deleting another thread leaves the open one untouched', async () => {
    seed()
    const { result } = renderHook(() => useThreads(connection, 'graph-a'))

    await waitFor(() => expect(result.current.threads).toHaveLength(1))
    act(() => result.current.selectThread('thread-a'))
    await waitFor(() => expect(result.current.state).not.toBeNull())

    await act(async () => {
      await result.current.deleteThread('thread-b')
    })

    expect(result.current.threadId).toBe('thread-a')
    expect(result.current.state?.values).toEqual({ topic: 'a' })
  })
})

describe('a run that just started', () => {
  const connection = { url: 'http://lg.example.test' }

  test('marks the thread busy without waiting for the next refresh', async () => {
    mocks.api.searchThreads.mockResolvedValue([
      {
        thread_id: 'thread-a',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        metadata: {},
        status: 'idle',
      },
    ])
    const { result } = renderHook(() => useThreads(connection, 'graph-a'))
    await waitFor(() => expect(result.current.threads).toHaveLength(1))
    expect(result.current.threads[0].status).toBe('idle')

    act(() => result.current.markThreadBusy('thread-a'))

    // This is what the chip beside the thread reads; before the fix it kept
    // saying "空闲" for the whole run unless the list was refreshed by hand.
    expect(result.current.threads[0].status).toBe('busy')
  })

  test('leaves other threads alone', async () => {
    mocks.api.searchThreads.mockResolvedValue([
      { thread_id: 'thread-a', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', metadata: {}, status: 'idle' },
      { thread_id: 'thread-b', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', metadata: {}, status: 'interrupted' },
    ])
    const { result } = renderHook(() => useThreads(connection, 'graph-a'))
    await waitFor(() => expect(result.current.threads).toHaveLength(2))

    act(() => result.current.markThreadBusy('thread-a'))

    expect(result.current.threads.find((t) => t.thread_id === 'thread-b')?.status).toBe('interrupted')
  })
})
