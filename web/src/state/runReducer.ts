/**
 * Reduces a LangGraph run's SSE events into everything the UI draws: per-node
 * execution status, the running state values, any interrupt, and a log.
 *
 * Kept pure and separate from React so the event handling -- the part most
 * likely to be wrong -- can be tested directly against recorded streams.
 */
import type { DebugEvent, Interrupt, StreamEvent } from '../api/types'
import type { NodeStatus } from '../lib/layout'
import { t } from '../i18n'

export type RunStatus = 'idle' | 'starting' | 'running' | 'interrupted' | 'done' | 'error' | 'cancelled'

export type LogKind =
  | 'meta'
  | 'node-start'
  | 'node-end'
  | 'update'
  | 'values'
  | 'interrupt'
  | 'token'
  | 'error'
  | 'other'

export interface LogEntry {
  id: number
  at: number
  kind: LogKind
  label: string
  node?: string
  payload?: unknown
  durationMs?: number
  isError?: boolean
  /** Payload released to bound memory; the entry itself is still a timeline mark. */
  payloadDropped?: boolean
}

export interface LlmBlock {
  /** Node that produced the chunks, when the stream metadata names one. */
  node: string | null
  at: number
  text: string
  /**
   * Still receiving chunks. A tool-call message or a resume closes the block,
   * so the next text becomes a new chat turn instead of being glued onto the
   * previous answer.
   */
  open?: boolean
}

export interface RunState {
  status: RunStatus
  runId?: string
  /** Newest last. Capped, because a long run can emit thousands of events. */
  log: LogEntry[]
  /** Streamed model output, concatenated per node (not per token). */
  llm: LlmBlock[]
  statuses: Record<string, NodeStatus>
  runCounts: Record<string, number>
  durations: Record<string, number>
  values: Record<string, unknown> | null
  interrupt: Interrupt | null
  /**
   * Nodes the server says are next, from the thread state after a run ended.
   * A static breakpoint parks the run without ever calling `interrupt()`, so
   * without this there was no way to tell "paused" from "finished".
   */
  pausedNext: string[]
  error: string | null
  startedAt: number | null
  finishedAt: number | null
  /** Node name -> wall-clock start, used to compute durations. */
  nodeStartedAt: Record<string, number>
  nextId: number
}

export const MAX_LOG_ENTRIES = 500

/** Bound on retained model output: 120k characters is ~300 pages of text. */
export const MAX_LLM_CHARS = 120_000
export const MAX_LLM_BLOCKS = 200

/**
 * How many log entries keep their payload.
 *
 * The log held every payload by reference, and LangGraph re-sends the whole
 * graph state on each superstep, so 600 steps of a graph with a 2 MB state
 * pinned ~772 MB of heap and took the tab with it. Entries older than this
 * keep their timestamp, label and timing -- only the payload is released.
 */
export const RETAINED_PAYLOADS = 25

export const initialRunState: RunState = {
  status: 'idle',
  log: [],
  llm: [],
  statuses: {},
  runCounts: {},
  durations: {},
  values: null,
  interrupt: null,
  pausedNext: [],
  error: null,
  startedAt: null,
  finishedAt: null,
  nodeStartedAt: {},
  nextId: 1,
}

export type RunAction =
  | { type: 'start'; at: number; resume: boolean }
  | { type: 'event'; event: StreamEvent; at: number }
  | { type: 'events'; events: Array<{ event: StreamEvent; at: number }> }
  | { type: 'finish'; status: RunStatus; at: number; error?: string }
  | {
      /** The thread came back parked: nodes are next and the run stopped. */
      type: 'parked'
      next: string[]
      interrupt: Interrupt | null
      at: number
    }
  | {
      type: 'hydrate'
      values: Record<string, unknown> | null
      interrupt: Interrupt | null
      next: string[]
      /** Nodes known to have run, oldest first, reconstructed from checkpoints. */
      ran?: string[]
      /** The server's verdict on this thread, when the caller knows it. */
      threadStatus?: string
      /** Nodes whose last task raised; painted red with their message ready. */
      failed?: string[]
    }
  | { type: 'reset' }

export function runReducer(state: RunState, action: RunAction): RunState {
  switch (action.type) {
    case 'reset':
      return { ...initialRunState }

    case 'start':
      return {
        ...initialRunState,
        nextId: state.nextId,
        status: 'starting',
        startedAt: action.at,
        // Resuming continues the same thread, so everything already on screen
        // stays until the server sends fresher information. Dropping statuses
        // here used to blank the canvas the moment you answered an interrupt.
        values: action.resume ? state.values : null,
        log: action.resume ? state.log.slice(-MAX_LOG_ENTRIES) : [],
        llm: action.resume ? state.llm.map((block) => ({ ...block, open: false })) : [],
        runCounts: action.resume ? state.runCounts : {},
        statuses: action.resume ? state.statuses : {},
        durations: action.resume ? state.durations : {},
        nodeStartedAt: action.resume ? state.nodeStartedAt : {},
      }

    case 'finish': {
      // The stream ending is not evidence that the run succeeded. If the server
      // already told us the run was interrupted or failed, that verdict stands
      // -- reporting "done" over the top of an `event: error` is how a crashed
      // run came to render green.
      const settled = TERMINAL_STATUSES.has(state.status) && action.status === 'done' ? state.status : action.status
      return {
        ...state,
        status: settled,
        error: action.error ?? state.error,
        finishedAt: action.at,
        statuses: clearTransientStatuses(state.statuses, settled),
      }
    }

    case 'parked': {
      // A failed run leaves nodes in `next` too, so "nodes are next" alone does
      // not mean parked. Never turn an error into a pause.
      if (state.status === 'error') return state
      // A dynamic interrupt already told us what it wants; only fill in the
      // missing piece (which nodes are next), never blank the question.
      if (state.status === 'interrupted' && state.interrupt) {
        return { ...state, pausedNext: action.next }
      }
      // `cancelled` is the outcome that leaves queued/running nodes as
      // "stopped" rather than "done" -- exactly what a parked run is.
      const statuses = clearTransientStatuses(state.statuses, 'cancelled')
      for (const node of action.next) {
        statuses[node] = action.interrupt ? 'interrupted' : 'queued'
      }
      return {
        ...state,
        status: 'interrupted',
        interrupt: action.interrupt,
        pausedNext: action.next,
        finishedAt: action.at,
        statuses,
      }
    }

    case 'hydrate': {
      // Reopening a thread used to blank the canvas, even though the server's
      // checkpoint history says exactly which nodes ran and how many times.
      const statuses: Record<string, NodeStatus> = {}
      const runCounts: Record<string, number> = {}
      for (const node of action.ran ?? []) {
        statuses[node] = 'done'
        runCounts[node] = (runCounts[node] ?? 0) + 1
      }
      for (const node of action.next) {
        statuses[node] = action.interrupt ? 'interrupted' : 'queued'
      }
      // A failure outranks "ran" and "queued": the node ran, but did not
      // finish, and the canvas has to say so or the thread looks merely slow.
      for (const node of action.failed ?? []) {
        statuses[node] = 'error'
      }
      // A thread that ran nodes and still has nodes queued is parked on a
      // breakpoint, so reopening it must offer Continue too -- not just the
      // threads that asked a question. A failed thread also has nodes queued,
      // so its own status has to veto the guess.
      const parkedOnBreakpoint =
        !action.interrupt && action.next.length > 0 && (action.ran?.length ?? 0) > 0 && action.threadStatus !== 'error'
      return {
        ...state,
        values: action.values,
        interrupt: action.interrupt,
        pausedNext: action.next,
        statuses,
        runCounts,
        status: action.interrupt || parkedOnBreakpoint ? 'interrupted' : state.status === 'running' ? 'idle' : state.status,
      }
    }

    case 'event':
      return applyEvent(state, action.event, action.at)

    case 'events':
      // One commit per animation frame instead of one per frame off the wire.
      // At 30 tokens/second the per-event path spent ~70% of the main thread in
      // React, which is what made the Cancel button feel dead.
      return action.events.reduce((acc, { event, at }) => applyEvent(acc, event, at), state)
  }
}

const TERMINAL_STATUSES = new Set<RunStatus>(['interrupted', 'error'])

/**
 * A run that ends leaves no node mid-flight -- but only a *successful* finish
 * means the node completed. Cancelling or failing mid-node must not paint it
 * green; the node stopped, it did not finish.
 */
function clearTransientStatuses(
  statuses: Record<string, NodeStatus>,
  outcome: RunStatus,
): Record<string, NodeStatus> {
  const next: Record<string, NodeStatus> = {}
  for (const [node, status] of Object.entries(statuses)) {
    if (status !== 'running' && status !== 'queued') {
      next[node] = status
      continue
    }
    if (outcome === 'done') next[node] = 'done'
    else if (outcome === 'error' && status === 'running') next[node] = 'error'
    else next[node] = 'stopped'
  }
  return next
}

function applyEvent(state: RunState, event: StreamEvent, at: number): RunState {
  // Subgraph streams arrive as `updates|<namespace>`; treat them as their base
  // mode so a graph with subgraphs still lights up.
  const [mode] = event.event.split('|')

  switch (mode) {
    case 'metadata': {
      const runId = (event.data as { run_id?: string } | null)?.run_id
      return log({ ...state, runId, status: 'running' }, at, {
        kind: 'meta',
        label: runId ? t('log.runStartedId', { id: runId.slice(0, 8) }) : t('log.runStarted'),
        payload: event.data,
      })
    }

    case 'debug':
      return applyDebug(state, event.data as DebugEvent, at)

    case 'values': {
      const values = isRecord(event.data) ? event.data : state.values
      return log({ ...state, values, status: state.status === 'starting' ? 'running' : state.status }, at, {
        kind: 'values',
        label: t('log.stateUpdated'),
        payload: event.data,
      })
    }

    case 'updates':
      return applyUpdates(state, event.data, at)

    case 'messages':
    case 'messages-tuple': {
      const label = describeToken(event.data)
      if (!label) {
        // A non-text message (tool call, empty chunk) ends the current answer:
        // text that follows belongs to a new chat turn, not the old bubble.
        const last = state.llm[state.llm.length - 1]
        if (last && last.open !== false) {
          return { ...state, llm: [...state.llm.slice(0, -1), { ...last, open: false }] }
        }
        return state
      }
      const node = tokenNode(event.data)
      const logged = log(state, at, { kind: 'token', label, node: node ?? undefined, payload: event.data })
      return { ...logged, llm: appendLlm(logged.llm, node, at, label) }
    }

    case 'error': {
      // A real langgraph-api crash arrives as a top-level `error` frame with no
      // `task_result` at all, so the node never leaves `running` on its own.
      const message = describeError(event.data)
      const statuses = { ...state.statuses }
      for (const [node, status] of Object.entries(statuses)) {
        if (status === 'running') statuses[node] = 'error'
      }
      return log({ ...state, statuses, status: 'error', error: message }, at, {
        kind: 'error',
        label: message,
        payload: event.data,
        isError: true,
      })
    }

    case 'end':
      // A failed run also ends. Ending is not evidence of success, so an
      // `end` frame must not overwrite the error that came before it.
      if (state.status === 'error') return { ...state, finishedAt: at }
      return { ...state, status: state.status === 'interrupted' ? 'interrupted' : 'done', finishedAt: at }

    default:
      return log(state, at, { kind: 'other', label: event.event, payload: event.data })
  }
}

function applyDebug(state: RunState, debug: DebugEvent | null, at: number): RunState {
  if (!debug || typeof debug !== 'object') return state

  if (debug.type === 'task') {
    const node = debug.payload?.name
    if (!node) return state
    return log(
      {
        ...state,
        status: 'running',
        statuses: { ...state.statuses, [node]: 'running' },
        nodeStartedAt: { ...state.nodeStartedAt, [node]: at },
        runCounts: { ...state.runCounts, [node]: (state.runCounts[node] ?? 0) + 1 },
      },
      at,
      { kind: 'node-start', label: node, node, payload: debug.payload?.input },
    )
  }

  if (debug.type === 'task_result') {
    const node = debug.payload?.name
    if (!node) return state
    const failed = Boolean(debug.payload?.error)
    // A task that returns interrupts did not complete; it is parked.
    const parked = (debug.payload?.interrupts?.length ?? 0) > 0
    const startedAt = state.nodeStartedAt[node]
    const durationMs = startedAt ? at - startedAt : undefined
    return log(
      {
        ...state,
        statuses: { ...state.statuses, [node]: failed ? 'error' : parked ? 'interrupted' : 'done' },
        durations: durationMs ? { ...state.durations, [node]: durationMs } : state.durations,
      },
      at,
      {
        kind: 'node-end',
        label: node,
        node,
        durationMs,
        isError: failed,
        payload: failed ? debug.payload?.error : debug.payload?.result,
      },
    )
  }

  if (debug.type === 'checkpoint') {
    const next = debug.payload?.next ?? []
    const statuses = { ...state.statuses }
    for (const node of next) {
      // Do not downgrade a node that is already executing.
      if (statuses[node] !== 'running') statuses[node] = 'queued'
    }
    return { ...state, statuses }
  }

  return state
}

function applyUpdates(state: RunState, data: unknown, at: number): RunState {
  if (!isRecord(data)) return state
  let next = state

  for (const [key, payload] of Object.entries(data)) {
    if (key === '__interrupt__') {
      const interrupt = firstInterrupt(payload)
      const statuses = { ...next.statuses }
      for (const [node, status] of Object.entries(statuses)) {
        if (status === 'running') statuses[node] = 'interrupted'
      }
      next = log({ ...next, statuses, interrupt, status: 'interrupted' }, at, {
        kind: 'interrupt',
        label: t('log.waitingForInput'),
        payload: interrupt?.value ?? payload,
      })
      continue
    }
    // `updates` alone is enough to drive node status when `debug` is off.
    // Note this does NOT clear `interrupt`: a resume emits the resumed node's
    // update before anything else, and clearing here dropped the Resume card
    // with no way to get it back in-session.
    const statuses = next.statuses[key] === 'running' ? next.statuses : { ...next.statuses, [key]: 'done' as NodeStatus }
    next = log({ ...next, statuses }, at, {
      kind: 'update',
      label: key,
      node: key,
      payload,
    })
  }
  return next
}

function firstInterrupt(payload: unknown): Interrupt | null {
  if (Array.isArray(payload) && payload.length > 0) return payload[0] as Interrupt
  if (isRecord(payload)) return payload as unknown as Interrupt
  return null
}

function describeToken(data: unknown): string | null {
  if (!Array.isArray(data) || data.length === 0) return null
  const chunk = data[0] as { content?: unknown } | null
  const content = chunk?.content
  if (typeof content === 'string') return content.length > 0 ? content : null
  // Some providers stream content as typed blocks rather than one string.
  if (Array.isArray(content)) {
    const text = content
      .map((part) => {
        if (typeof part === 'string') return part
        if (isRecord(part) && typeof part.text === 'string') return part.text
        return ''
      })
      .join('')
    return text.length > 0 ? text : null
  }
  return null
}

/** The node a messages-tuple frame came from, when the metadata says so. */
function tokenNode(data: unknown): string | null {
  if (!Array.isArray(data) || data.length < 2 || !isRecord(data[1])) return null
  const metadata = data[1]
  const node = metadata.langgraph_node ?? metadata.node
  return typeof node === 'string' && node ? node : null
}

/**
 * Append a streamed chunk to the model output view.
 *
 * Consecutive chunks from the same node are one message; a different node
 * starts a new block, so reading the LLM text does not mean reading 900 one-token
 * log rows. Oldest blocks and characters are dropped first when over budget.
 */
function appendLlm(blocks: LlmBlock[], node: string | null, at: number, text: string): LlmBlock[] {
  const last = blocks[blocks.length - 1]
  const continues = last && last.node === node && last.open !== false
  let next = continues
    ? [...blocks.slice(0, -1), { ...last, text: last.text + text }]
    : [...blocks, { node, at, text, open: true }]
  let total = next.reduce((sum, block) => sum + block.text.length, 0)
  while (next.length > 1 && (next.length > MAX_LLM_BLOCKS || total > MAX_LLM_CHARS)) {
    total -= next[0].text.length
    next = next.slice(1)
  }
  return next
}

function describeError(data: unknown): string {
  if (typeof data === 'string') return data
  if (isRecord(data)) {
    const message = data.message ?? data.error ?? data.detail
    if (typeof message === 'string') return message
    return JSON.stringify(data)
  }
  return t('log.runFailed')
}
function log(state: RunState, at: number, entry: Omit<LogEntry, 'id' | 'at'>): RunState {
  // A `values` frame carries the entire graph state. The State tab already
  // renders the current one in full and the History tab has the past ones, so
  // keeping a second copy per superstep buys nothing and costs everything.
  const item: LogEntry =
    entry.kind === 'values'
      ? { ...entry, payload: undefined, payloadDropped: true, id: state.nextId, at }
      : { ...entry, id: state.nextId, at }

  const nextLog = state.log.length >= MAX_LOG_ENTRIES ? [...state.log.slice(1), item] : [...state.log, item]

  // Release exactly one payload per append: O(1), and it keeps the number of
  // retained payloads at a constant regardless of how long the run goes on.
  const cutoff = nextLog.length - RETAINED_PAYLOADS - 1
  if (cutoff >= 0 && nextLog[cutoff].payload !== undefined) {
    nextLog[cutoff] = { ...nextLog[cutoff], payload: undefined, payloadDropped: true }
  }

  return { ...state, log: nextLog, nextId: state.nextId + 1 }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
