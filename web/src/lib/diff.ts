/**
 * Compare two state snapshots, the way a checkpoint trace needs to show it.
 *
 * Only shallow differences are reported: graph state is a flat record of
 * channel values, and a deep diff of a 200-line lyrics field is noise once the
 * key itself already says "this is the field that changed".
 */
export type DiffKind = 'added' | 'removed' | 'changed'

export interface ValueDiff {
  key: string
  kind: DiffKind
  before?: unknown
  after?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/** Same value? Reference equality first, then a cheap JSON compare for structure. */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (a === null || b === null || a === undefined || b === undefined) return false
  if (typeof a !== 'object' || typeof b !== 'object') return false
  try {
    return JSON.stringify(a) === JSON.stringify(b)
  } catch {
    return false
  }
}

export function diffValues(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
): ValueDiff[] {
  const old = isRecord(before) ? before : {}
  const next = isRecord(after) ? after : {}
  const keys = new Set([...Object.keys(old), ...Object.keys(next)])
  const out: ValueDiff[] = []
  for (const key of keys) {
    const had = Object.prototype.hasOwnProperty.call(old, key)
    const has = Object.prototype.hasOwnProperty.call(next, key)
    if (!had && has) out.push({ key, kind: 'added', after: next[key] })
    else if (had && !has) out.push({ key, kind: 'removed', before: old[key] })
    else if (!sameValue(old[key], next[key])) {
      out.push({ key, kind: 'changed', before: old[key], after: next[key] })
    }
  }
  // Stable, readable order rather than insertion order across two objects.
  return out.sort((a, b) => a.key.localeCompare(b.key))
}
