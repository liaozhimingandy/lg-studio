/**
 * Group a thread's checkpoints by the run that produced them.
 *
 * A thread is not one history: it is a sequence of runs, and re-running a
 * thread writes a fresh set of checkpoints on top of the old ones. Flattening
 * both into a single list makes the newest run's step 1 look like a step of the
 * run before it, which is exactly how a trace becomes unreadable.
 */
import type { RunSummary, ThreadState } from '../api/types'

export interface TraceRun {
  runId: string
  /** Where this run sits in the list: server verdict, or the checkpoints' own. */
  status: string
  error?: string | null
  createdAt: string | null
  updatedAt: string | null
  /** Newest first, as the server returns them. */
  checkpoints: ThreadState[]
  /** Node names this run touched, oldest first. */
  nodes: string[]
  /** Wall-clock each step took, keyed by the checkpoint the step produced. */
  gaps: Record<string, number>
  /** Sum of the steps a node took across this run. */
  nodeDurations: Record<string, number>
  firstStep?: number
  lastStep?: number
  /** True when the run predates our run list and only exists as checkpoints. */
  orphan?: boolean
}

function stepOf(entry: ThreadState): number | undefined {
  return (entry.metadata as { step?: number } | undefined)?.step
}

function runIdOf(entry: ThreadState): string | null {
  const meta = entry.metadata as { run_id?: unknown } | undefined
  return typeof meta?.run_id === 'string' ? meta.run_id : null
}

export function buildTrace(history: ThreadState[], runs: RunSummary[]): TraceRun[] {
  const byRun = new Map<string, ThreadState[]>()
  const orphans: ThreadState[] = []
  for (const entry of history) {
    const runId = runIdOf(entry)
    if (!runId) {
      orphans.push(entry)
      continue
    }
    const bucket = byRun.get(runId)
    if (bucket) bucket.push(entry)
    else byRun.set(runId, [entry])
  }

  const known = new Map(runs.map((run) => [run.run_id, run]))
  const out: TraceRun[] = []

  for (const run of runs) {
    const entries = byRun.get(run.run_id)
    if (!entries || entries.length === 0) continue
    byRun.delete(run.run_id)
    out.push({
      runId: run.run_id,
      status: run.status,
      error: run.error_message ?? null,
      createdAt: run.created_at ?? null,
      updatedAt: run.updated_at ?? null,
      checkpoints: entries,
      nodes: nodesOf(entries),
      ...timingOf(entries),
      ...stepsOf(entries),
    })
  }

  // Checkpoints whose run the server did not list (trimmed by the limit, or
  // written by another client): show them rather than silently losing history.
  for (const [runId, entries] of byRun) {
    const meta = known.get(runId)
    out.push({
      runId,
      status: meta?.status ?? 'unknown',
      error: meta?.error_message ?? null,
      createdAt: meta?.created_at ?? entries[0]?.created_at ?? null,
      updatedAt: meta?.updated_at ?? null,
      checkpoints: entries,
      nodes: nodesOf(entries),
      ...timingOf(entries),
      orphan: true,
      ...stepsOf(entries),
    })
  }

  if (orphans.length > 0) {
    out.push({
      runId: '',
      status: 'unknown',
      error: null,
      createdAt: orphans[0]?.created_at ?? null,
      updatedAt: null,
      checkpoints: orphans,
      nodes: nodesOf(orphans),
      ...timingOf(orphans),
      orphan: true,
      ...stepsOf(orphans),
    })
  }

  return out
}

/** Which run holds this checkpoint, for "expand the one you are looking at". */
export function runHolding(trace: TraceRun[], checkpointId: string | null): TraceRun | null {
  if (!checkpointId) return null
  for (const run of trace) {
    const hit = run.checkpoints.some(
      (entry) => (entry.checkpoint_id ?? entry.checkpoint?.checkpoint_id) === checkpointId,
    )
    if (hit) return run
  }
  return null
}

/**
 * How long each step took, from checkpoint timestamps.
 *
 * The server does not store per-node timings, but a checkpoint is written when
 * a superstep ends: the node pending at one checkpoint is exactly what ran
 * before the next one was written. That difference is the node's wall clock.
 */
function timingOf(entries: ThreadState[]): {
  gaps: Record<string, number>
  nodeDurations: Record<string, number>
} {
  const gaps: Record<string, number> = {}
  const nodeDurations: Record<string, number> = {}
  const ordered = [...entries]
    .filter((entry) => entry.created_at)
    .sort((a, b) => Date.parse(a.created_at!) - Date.parse(b.created_at!))

  for (let i = 1; i < ordered.length; i += 1) {
    const before = ordered[i - 1]
    const after = ordered[i]
    const node = before.next[0] ?? before.tasks?.[0]?.name
    if (!node || node.startsWith('__')) continue
    const ms = Date.parse(after.created_at!) - Date.parse(before.created_at!)
    if (!Number.isFinite(ms) || ms < 0) continue
    const id = after.checkpoint_id ?? after.checkpoint?.checkpoint_id
    if (id) gaps[id] = ms
    nodeDurations[node] = (nodeDurations[node] ?? 0) + ms
  }
  return { gaps, nodeDurations }
}

function nodesOf(entries: ThreadState[]): string[] {
  const names: string[] = []
  // Oldest first so the order reads like the graph executing.
  for (const entry of [...entries].reverse()) {
    const pending = entry.tasks?.map((task) => task.name) ?? []
    for (const name of [...pending, ...entry.next]) {
      if (!name || name.startsWith('__')) continue
      if (names[names.length - 1] !== name) names.push(name)
    }
  }
  return names
}

function stepsOf(entries: ThreadState[]): { firstStep?: number; lastStep?: number } {
  const steps = entries
    .map(stepOf)
    .filter((step): step is number => step !== undefined && step >= 0)
  if (steps.length === 0) return {}
  return { firstStep: Math.min(...steps), lastStep: Math.max(...steps) }
}
