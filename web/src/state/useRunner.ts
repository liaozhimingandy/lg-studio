/** Drives a run: opens the stream, folds events into state, handles cancel. */
import { useCallback, useEffect, useReducer, useRef } from 'react'
import { api, ApiError, type Connection } from '../api/client'
import type { Interrupt, RunCreate, StreamEvent } from '../api/types'
import { t } from '../i18n'
import { initialRunState, runReducer, type RunState } from './runReducer'

export interface StartOptions {
  input: Record<string, unknown> | null
  /** Overrides the hook's thread, for a thread created moments ago. */
  threadId?: string
  checkpointId?: string
  interruptBefore?: string[]
  interruptAfter?: string[]
}

export interface Runner {
  run: RunState
  isActive: boolean
  start: (options: StartOptions) => Promise<void>
  resume: (value: unknown, breaks?: { before?: string[]; after?: string[] }) => Promise<void>
  /** Continue a thread parked on a static breakpoint (no question was asked). */
  continueRun: (breaks?: { before?: string[]; after?: string[] }) => Promise<void>
  cancel: () => Promise<void>
  reset: () => void
  hydrate: (
    values: Record<string, unknown> | null,
    interrupt: Interrupt | null,
    next: string[],
    ran?: string[],
    threadStatus?: string,
    failed?: string[],
  ) => void
}

const STREAM_MODES: RunCreate['stream_mode'] = ['values', 'updates', 'debug', 'messages-tuple']

/** Who pauses on a static breakpoint: the run body needs both lists back. */
interface Breaks {
  before?: string[]
  after?: string[]
}

/**
 * Ask the thread whether the run that just ended is actually parked.
 *
 * A stream ending means "nothing more is coming", not "the graph finished":
 * a static breakpoint stops between nodes without ever calling `interrupt()`.
 * The thread state knows the difference -- `next` is non-empty when nodes are
 * still queued.
 *
 * The checkpoint that carries `next` lands a moment *after* the last frame, so
 * a single read right at `end` can see an empty `next` and call a parked run
 * finished. Read twice before believing it.
 */
async function readParked(
  connection: Connection,
  threadId: string,
): Promise<{ next: string[]; interrupt: Interrupt | null } | null> {
  const attempts = 3
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 250))
    try {
      const state = await api.threadState(connection, threadId)
      // `__end__` in next means the graph is done, not parked.
      const next = (state.next ?? []).filter((name) => name !== '__end__')
      if (next.length > 0) return { next, interrupt: state.interrupts?.[0] ?? null }
    } catch {
      // Not knowing is not a reason to claim success; retry, then fall back.
    }
  }
  return null
}

function withBreaks(body: RunCreate, breaks?: Breaks): RunCreate {
  const next: RunCreate = { ...body }
  if (breaks?.before?.length) next.interrupt_before = breaks.before
  if (breaks?.after?.length) next.interrupt_after = breaks.after
  return next
}

export function useRunner(
  connection: Connection | null,
  assistantId: string | null,
  threadId: string | null,
  onSettled?: () => void,
  /** Called once the server has accepted a run, before its stream starts. */
  onStarted?: (threadId: string) => void,
): Runner {
  const [run, dispatch] = useReducer(runReducer, initialRunState)
  const abortRef = useRef<AbortController | null>(null)
  const runIdRef = useRef<string | undefined>(undefined)
  runIdRef.current = run.runId
  /** thread id -> run id for runs this session submitted and has not settled. */
  const runningRef = useRef<Map<string, string>>(new Map())
  /** Which thread the stream currently being watched belongs to. */
  const watchingThread = useRef<string | null>(null)
  // Creating a thread and starting a run happen in the same click, one render
  // apart, so the callbacks below read the id from a ref rather than a closure.
  const threadIdRef = useRef<string | null>(threadId)
  threadIdRef.current = threadId

  // Never leave a stream open behind a closed view.
  useEffect(
    () => () => {
      abortRef.current?.abort()
    },
    [],
  )

  /**
   * Watch a run that already exists, from now on.
   *
   * Runs are created detached (POST /runs) and only then subscribed to, so
   * dropping this stream -- switching threads, closing the tab -- never stops
   * the run. That is the whole point: a run belongs to the thread, not to the
   * tab that started it.
   */
  const watch = useCallback(
    async (target: string, runId: string, resume: boolean) => {
      if (!connection) return
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      watchingThread.current = target
      dispatch({ type: 'start', at: Date.now(), resume })

      // The event buffer is per-stream, not per-hook: a superseded stream can
      // still emit one or two frames after its abort, and those must never
      // land in the thread that took over the view.
      let pending: Array<{ event: StreamEvent; at: number }> = []
      let frame: number | null = null
      const flushLocal = () => {
        frame = null
        if (pending.length === 0) return
        const batch = pending
        pending = []
        dispatch({ type: 'events', events: batch })
      }
      const enqueueLocal = (event: StreamEvent, at: number) => {
        pending.push({ event, at })
        if (frame !== null) return
        frame =
          typeof requestAnimationFrame === 'function'
            ? requestAnimationFrame(flushLocal)
            : (setTimeout(flushLocal, 16) as unknown as number)
      }
      const stopFlush = () => {
        if (frame !== null) cancelAnimationFrame(frame)
        frame = null
      }

      try {
        let failed = false
        for await (const event of api.joinRun(connection, target, runId, controller.signal)) {
          if (controller.signal.aborted) break
          if (event.event === 'error') failed = true
          enqueueLocal(event, Date.now())
        }
        // Drain whatever is still queued before declaring the run over, or the
        // last few frames would be folded in after the terminal status.
        flushLocal()
        stopFlush()
        // Another thread's run (or a thread switch) took the view while this
        // one was streaming: it was dropped on purpose, and reporting over the
        // thread you are now watching would mislabel that run.
        if (abortRef.current !== controller) return
        if (!controller.signal.aborted && !failed) {
          const parked = await readParked(connection, target)
          if (parked) {
            dispatch({ type: 'parked', next: parked.next, interrupt: parked.interrupt, at: Date.now() })
          } else {
            dispatch({ type: 'finish', status: 'done', at: Date.now() })
          }
          runningRef.current.delete(target)
        } else if (!controller.signal.aborted) {
          // A failed run already dispatched its own error status.
          dispatch({ type: 'finish', status: 'error', at: Date.now() })
          runningRef.current.delete(target)
        }
      } catch (err) {
        flushLocal()
        stopFlush()
        if (abortRef.current !== controller) return
        if (controller.signal.aborted || (err as Error)?.name === 'AbortError') {
          dispatch({ type: 'finish', status: 'cancelled', at: Date.now() })
        } else {
          const message = err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'the run failed'
          dispatch({ type: 'finish', status: 'error', at: Date.now(), error: message })
          runningRef.current.delete(target)
        }
      } finally {
        stopFlush()
        if (abortRef.current === controller) {
          abortRef.current = null
          watchingThread.current = null
        }
        onSettled?.()
      }
    },
    [connection?.url, connection?.apiKey, onSettled],
  )

  /** Create the run on the server, then watch it. */
  const submit = useCallback(
    async (body: RunCreate, resume: boolean, overrideThreadId?: string) => {
      const target = overrideThreadId ?? threadIdRef.current
      if (!connection || !target) return
      dispatch({ type: 'start', at: Date.now(), resume })
      try {
        const created = await api.createRun(connection, target, body)
        runningRef.current.set(target, created.run_id)
        runIdRef.current = created.run_id
        onStarted?.(target)
        await watch(target, created.run_id, resume)
      } catch (err) {
        const message = err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'the run could not start'
        dispatch({ type: 'finish', status: 'error', at: Date.now(), error: message })
        onSettled?.()
      }
    },
    [connection?.url, connection?.apiKey, watch, onSettled, onStarted],
  )

  // Leaving a thread only stops watching it: the run keeps going, and the
  // entry in runningRef is what lets this view re-join it on the way back.
  useEffect(() => {
    const watching = watchingThread.current
    if (!watching || watching === threadId) return
    const controller = abortRef.current
    // Null it first: `watch` treats "not the current controller" as a
    // deliberate hand-off and stays quiet instead of reporting a cancel.
    abortRef.current = null
    watchingThread.current = null
    controller?.abort()
  }, [threadId])

  // Re-join a run started earlier in this session when its thread is opened
  // again, so coming back shows live progress rather than a frozen snapshot.
  useEffect(() => {
    if (!connection || !threadId) return
    if (abortRef.current) return
    const runId = runningRef.current.get(threadId)
    if (!runId) return
    void watch(threadId, runId, true)
  }, [threadId, connection?.url, connection?.apiKey, watch])

  const start = useCallback(
    async (options: StartOptions) => {
      if (!assistantId) return
      const body: RunCreate = {
        assistant_id: assistantId,
        input: options.input,
        stream_mode: STREAM_MODES,
        stream_subgraphs: true,
        // Not 'cancel': dropping our end of the stream must not kill the run.
        // Starting a run on another thread does exactly that -- it aborts this
        // stream -- and with 'cancel' the server stopped thread one the moment
        // thread two was resumed. A run left behind still settles into a
        // checkpoint, which is what reopening that thread re-reads.
        on_disconnect: 'continue',
        if_not_exists: 'create',
      }
      if (options.checkpointId) body.checkpoint = { checkpoint_id: options.checkpointId }
      if (options.interruptBefore?.length) body.interrupt_before = options.interruptBefore
      if (options.interruptAfter?.length) body.interrupt_after = options.interruptAfter
      await submit(body, false, options.threadId)
    },
    [assistantId, submit],
  )

  const resume = useCallback(
    async (value: unknown, breaks?: Breaks) => {
      if (!assistantId) return
      await submit(withBreaks({
        assistant_id: assistantId,
        command: { resume: value },
        stream_mode: STREAM_MODES,
        stream_subgraphs: true,
        on_disconnect: 'continue',
      }, breaks), true)
    },
    [assistantId, submit],
  )

  /**
   * Continue past a static breakpoint.
   *
   * Nothing asked a question, so there is no resume value, and both obvious
   * bodies fail on the real server:
   *   - `input: null`            -> 422 "Must specify at least one of
   *                                 'input', 'command', or 'checkpoint'",
   *   - `command: {resume: ...}` -> "Cannot resume: thread is not in
   *                                 interrupted state", because a static park
   *                                 leaves the thread `idle`.
   * Re-entering from the parked checkpoint is what actually moves it: the run
   * restarts at `next`, and since the parked nodes are filtered out of the
   * breakpoint list by the caller, it walks straight past them and stops at
   * the next one instead.
   */
  const continueRun = useCallback(
    async (breaks?: Breaks) => {
      const target = threadIdRef.current
      if (!assistantId || !connection || !target) return
      let checkpointId: string | null = null
      try {
        const state = await api.threadState(connection, target)
        checkpointId = state.checkpoint_id ?? state.checkpoint?.checkpoint_id ?? null
      } catch {
        // Offline or busy: report below rather than sending a body the
        // server is known to reject.
      }
      if (!checkpointId) {
        dispatch({
          type: 'finish',
          status: 'error',
          at: Date.now(),
          error: t('bp.continueFailed'),
        })
        return
      }
      await submit(withBreaks({
        assistant_id: assistantId,
        checkpoint: { checkpoint_id: checkpointId },
        stream_mode: STREAM_MODES,
        stream_subgraphs: true,
        on_disconnect: 'continue',
      }, breaks), true)
    },
    [assistantId, connection?.url, connection?.apiKey, submit, dispatch],
  )

  const cancel = useCallback(async () => {
    const controller = abortRef.current
    const runId = runIdRef.current
    const target = threadIdRef.current
    controller?.abort()
    // Forget it: a cancelled run must not be re-joined when the thread reopens.
    if (target) runningRef.current.delete(target)
    // Aborting only drops our end of the stream; the run keeps going until the
    // server is told to stop. If that request fails the user needs to know --
    // swallowing it made "cancelled" a claim rather than a fact.
    let error: string | undefined
    if (connection && target && runId) {
      try {
        await api.cancelRun(connection, target, runId)
      } catch (err) {
        error = `stopped watching, but the server did not confirm the cancel: ${
          err instanceof Error ? err.message : String(err)
        }`
      }
    } else if (!runId) {
      error = 'stopped watching, but no run id was known so the server was not asked to stop'
    }
    dispatch({ type: 'finish', status: 'cancelled', at: Date.now(), error })
  }, [connection?.url, connection?.apiKey])

  const hydrate = useCallback(
    (
      values: Record<string, unknown> | null,
      interrupt: Interrupt | null,
      next: string[],
      ran?: string[],
      threadStatus?: string,
      failed?: string[],
    ) => {
      dispatch({ type: 'hydrate', values, interrupt, next, ran, threadStatus, failed })
    },
    [],
  )

  return {
    run,
    isActive: run.status === 'starting' || run.status === 'running',
    start,
    resume,
    continueRun,
    cancel,
    reset: useCallback(() => dispatch({ type: 'reset' }), []),
    hydrate,
  }
}
