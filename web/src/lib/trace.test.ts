import { describe, expect, it } from 'vitest'
import { buildTrace, runHolding } from './trace'
import type { RunSummary, ThreadState } from '../api/types'

function checkpoint(
  step: number,
  runId: string | null,
  next: string[],
  values: Record<string, unknown> = {},
): ThreadState {
  const id = `cp-${runId ?? 'none'}-${step}`
  const ref = { checkpoint_id: id, thread_id: 'thread-a', checkpoint_ns: '' }
  return {
    values,
    next,
    tasks: next.map((name) => ({
      id: `task-${name}-${step}`,
      name,
      error: null,
      interrupts: [],
      checkpoint: null,
      state: null,
    })),
    metadata: runId ? { step, run_id: runId } : { step },
    created_at: `2026-12-08T16:0${step}:00Z`,
    checkpoint: ref,
    checkpoint_id: id,
    parent_checkpoint: null,
    interrupts: [],
  }
}

function run(runId: string, status: string, error: string | null = null): RunSummary {
  return {
    run_id: runId,
    status,
    error_message: error,
    created_at: '2026-12-08T16:00:00Z',
    updated_at: '2026-12-08T16:03:00Z',
  }
}

describe('buildTrace', () => {
  it('splits a flattened history into the runs that wrote it', () => {
    // Newest first, the way /history returns it: run B's steps sit above run A's.
    const history = [
      checkpoint(4, 'run-b', ['polish']),
      checkpoint(3, 'run-b', ['lyrics']),
      checkpoint(2, 'run-a', ['lyrics']),
      checkpoint(1, 'run-a', ['planning']),
    ]
    const trace = buildTrace(history, [run('run-b', 'success'), run('run-a', 'error', 'boom')])

    expect(trace.map((entry) => entry.runId)).toEqual(['run-b', 'run-a'])
    expect(trace[0].checkpoints.map((entry) => entry.checkpoint_id)).toEqual([
      'cp-run-b-4',
      'cp-run-b-3',
    ])
    expect(trace[1].error).toBe('boom')
    expect(trace[1].firstStep).toBe(1)
    expect(trace[1].lastStep).toBe(2)
  })

  it('keeps checkpoints whose run is not in the run list instead of dropping them', () => {
    const history = [checkpoint(1, 'run-old', ['planning']), checkpoint(2, null, ['lyrics'])]
    const trace = buildTrace(history, [])

    expect(trace).toHaveLength(2)
    expect(trace[0].orphan).toBe(true)
    expect(trace[1].runId).toBe('')
    expect(trace[1].checkpoints).toHaveLength(1)
  })

  it('lists the nodes a run walked, without the terminal markers', () => {
    const history = [
      checkpoint(3, 'run-a', ['__end__']),
      checkpoint(2, 'run-a', ['music_prompt']),
      checkpoint(1, 'run-a', ['planning']),
    ]
    const trace = buildTrace(history, [run('run-a', 'success')])
    expect(trace[0].nodes).toEqual(['planning', 'music_prompt'])
  })

  it('ignores a listed run that has no checkpoints', () => {
    const trace = buildTrace([checkpoint(1, 'run-a', ['planning'])], [run('run-b', 'pending'), run('run-a', 'success')])
    expect(trace.map((entry) => entry.runId)).toEqual(['run-a'])
  })

  it('derives each step and each node duration from checkpoint timestamps', () => {
    const history = [
      checkpoint(3, 'run-a', ['__end__']),
      checkpoint(2, 'run-a', ['lyrics']),
      checkpoint(1, 'run-a', ['planning']),
    ]
    const trace = buildTrace(history, [run('run-a', 'success')])
    // The node pending at step N ran until step N+1 was written.
    expect(trace[0].gaps['cp-run-a-2']).toBe(60_000)
    expect(trace[0].gaps['cp-run-a-3']).toBe(60_000)
    expect(trace[0].nodeDurations).toEqual({ planning: 60_000, lyrics: 60_000 })
  })
})

describe('runHolding', () => {
  const history = [checkpoint(2, 'run-b', ['polish']), checkpoint(1, 'run-a', ['planning'])]

  it('finds the run a checkpoint belongs to', () => {
    const trace = buildTrace(history, [run('run-b', 'success'), run('run-a', 'success')])
    expect(runHolding(trace, 'cp-run-a-1')?.runId).toBe('run-a')
  })

  it('returns null when nothing is selected or the id is unknown', () => {
    const trace = buildTrace(history, [])
    expect(runHolding(trace, null)).toBeNull()
    expect(runHolding(trace, 'cp-nope')).toBeNull()
  })
})
