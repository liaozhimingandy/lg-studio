/**
 * Manual interrupt breakpoints, per graph, remembered per browser.
 *
 * These become `interrupt_before` / `interrupt_after` on the run request, which
 * is what LangGraph calls a static interrupt: the run parks before (or after)
 * the named node and waits for the next run to continue it. Distinct from
 * `interrupt()` inside a node, which answers a question the graph asked.
 */
import { useCallback } from 'react'
import { useLocalStorage } from './useLocalStorage'

export interface Breakpoints {
  /** Pause before these nodes run. */
  before: string[]
  /** Pause after these nodes finish. */
  after: string[]
}

export const NO_BREAKPOINTS: Breakpoints = { before: [], after: [] }

const STORAGE_KEY = 'lgstudio.breakpoints.v1'

type Store = Record<string, Breakpoints>

function clean(value: unknown): Breakpoints {
  const record = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
  const list = (input: unknown): string[] =>
    Array.isArray(input) ? input.filter((name): name is string => typeof name === 'string') : []
  return { before: list(record.before), after: list(record.after) }
}

export function hasBreakpoints(breakpoints: Breakpoints): boolean {
  return breakpoints.before.length > 0 || breakpoints.after.length > 0
}

export function useBreakpoints(graphId: string | null): {
  breakpoints: Breakpoints
  setBreakpoints: (next: Breakpoints) => void
} {
  const [store, setStore] = useLocalStorage<Store>(STORAGE_KEY, {})
  const all: Store = typeof store === 'object' && store !== null ? store : {}
  const breakpoints = graphId && all[graphId] ? clean(all[graphId]) : NO_BREAKPOINTS

  const setBreakpoints = useCallback(
    (next: Breakpoints) => {
      if (!graphId) return
      setStore((prev) => {
        const base: Store = typeof prev === 'object' && prev !== null ? prev : {}
        const copy: Store = { ...base }
        if (hasBreakpoints(next)) copy[graphId] = { before: [...next.before], after: [...next.after] }
        else delete copy[graphId]
        return copy
      })
    },
    [graphId, setStore],
  )

  return { breakpoints, setBreakpoints }
}
