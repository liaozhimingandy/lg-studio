/** Right-hand panel: current state, the event log, checkpoints, and schemas. */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { AssistantSchemas, RunSummary, ThreadState } from '../api/types'
import type { LlmBlock, LogEntry, RunState } from '../state/runReducer'
import { formatClock, formatDuration, formatRelative, shortId, shortStamp, summarize } from '../lib/format'
import { diffValues } from '../lib/diff'
import { buildTrace, runHolding, type TraceRun } from '../lib/trace'
import { describeSchema } from '../lib/schema'
import type { MessageKey } from '../i18n/messages'
import { useT } from '../i18n'
import { JsonView } from './JsonView'
import { AppTooltip } from './ui/AppTooltip'
import { AppCard } from './ui/AppCard'
import { AppStatusBadge, type AppStatusTone } from './ui/AppStatusBadge'

type Tab = 'state' | 'events' | 'history' | 'schema'

const TAB_ORDER: readonly Tab[] = ['state', 'events', 'history', 'schema']

const TAB_KEY = {
  state: 'inspector.tab.state',
  events: 'inspector.tab.events',
  history: 'inspector.tab.history',
  schema: 'inspector.tab.schema',
} as const

export interface InspectorProps {
  run: RunState
  threadState: ThreadState | null
  history: ThreadState[]
  schemas: AssistantSchemas | null
  selectedNode: string | null
  activeCheckpointId: string | null
  /** False when there is no thread to fork, or a run is already in flight. */
  canFork: boolean
  /** The server had more checkpoints than we asked for. */
  historyTruncated?: boolean
  /** Node id -> the error its last task raised, from this thread's checkpoints. */
  nodeErrors?: Record<string, string>
  /** The runs behind the checkpoints: a thread is re-run, not overwritten. */
  runs?: RunSummary[]
  /** State of a checkpoint the user asked to look at, not the newest state. */
  preview?: CheckpointPreview | null
  onInspectCheckpoint?: (checkpointId: string) => void
  onClearPreview?: () => void
  onForkFrom: (checkpointId: string) => void
}

export interface CheckpointPreview {
  checkpointId: string
  state: ThreadState | null
  loading: boolean
}

export function Inspector({
  run,
  threadState,
  history,
  schemas,
  selectedNode,
  activeCheckpointId,
  canFork,
  historyTruncated,
  nodeErrors,
  runs,
  preview,
  onInspectCheckpoint,
  onClearPreview,
  onForkFrom,
}: InspectorProps) {
  const { t } = useT()
  const [tab, setTab] = useState<Tab>('state')
  const tabListRef = useRef<HTMLElement>(null)

  const onTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TAB_ORDER.length) % TAB_ORDER.length
    else if (event.key === 'ArrowRight') nextIndex = (index + 1) % TAB_ORDER.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = TAB_ORDER.length - 1
    if (nextIndex === null) return
    event.preventDefault()
    setTab(TAB_ORDER[nextIndex])
    tabListRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus()
  }

  // A live run is the freshest truth; then the checkpoint being inspected;
  // then the persisted thread.
  const values = run.values ?? (preview?.state ?? threadState)?.values ?? null
  const trace = useMemo(() => buildTrace(history, runs ?? []), [history, runs])
  const inspect = useCallback(
    (checkpointId: string) => {
      setTab('state')
      onInspectCheckpoint?.(checkpointId)
    },
    [onInspectCheckpoint],
  )

  return (
    <aside className="panel inspector">
      <nav className="tabs" role="tablist" aria-label={t('topbar.inspectorTitle')} ref={tabListRef}>
        {TAB_ORDER.map((name, index) => (
          <button
            key={name}
            id={`inspector-tab-${name}`}
            role="tab"
            type="button"
            aria-selected={tab === name}
            aria-controls="inspector-panel"
            tabIndex={tab === name ? 0 : -1}
            className={tab === name ? 'tab is-active' : 'tab'}
            onClick={() => setTab(name)}
            onKeyDown={(event) => onTabKeyDown(event, index)}
          >
            {t(TAB_KEY[name])}
            {name === 'events' && run.log.length > 0 && <span className="tab-count">{run.log.length}</span>}
            {name === 'history' && trace.length > 0 && <span className="tab-count">{trace.length}</span>}
          </button>
        ))}
      </nav>

      <div
        className="panel-body"
        id="inspector-panel"
        role="tabpanel"
        aria-labelledby={`inspector-tab-${tab}`}
      >
        {tab === 'state' && (
          <StateTab
            values={values}
            threadState={preview?.state ?? threadState}
            preview={preview ?? null}
            onClearPreview={onClearPreview}
            run={run}
            selectedNode={selectedNode}
            nodeErrors={nodeErrors}
          />
        )}
        {tab === 'events' && (
          <EventsTab log={run.log} llm={run.llm} active={run.status === 'running' || run.status === 'starting'} />
        )}
        {tab === 'history' && (
          <TraceTab
            trace={trace}
            activeCheckpointId={activeCheckpointId}
            canFork={canFork}
            truncated={Boolean(historyTruncated)}
            onForkFrom={onForkFrom}
            onInspect={inspect}
          />
        )}
        {tab === 'schema' && <SchemaTab schemas={schemas} />}
      </div>
    </aside>
  )
}

function StateTab({
  values,
  threadState,
  preview,
  onClearPreview,
  run,
  selectedNode,
  nodeErrors,
}: {
  values: Record<string, unknown> | null
  threadState: ThreadState | null
  preview: CheckpointPreview | null
  onClearPreview?: () => void
  run: RunState
  selectedNode: string | null
  nodeErrors?: Record<string, string>
}) {
  const { t } = useT()
  const [copied, setCopied] = useState(false)
  const step = (preview?.state?.metadata as { step?: number } | undefined)?.step
  const nodeUpdate = useMemo(() => {
    if (!selectedNode) return undefined
    // The most recent thing this node produced, newest first.
    return [...run.log].reverse().find((entry) => entry.node === selectedNode && entry.kind === 'update')
  }, [run.log, selectedNode])

  // Persisted failures come from the checkpoints; a run watched live reports
  // them as an error entry in the log. Either way, one message per node.
  const failure = useMemo(() => {
    if (!selectedNode) return null
    const stored = nodeErrors?.[selectedNode]
    if (stored) return stored
    const live = [...run.log]
      .reverse()
      .find((entry) => entry.node === selectedNode && entry.isError)
    if (!live) return null
    return summarize(live.payload ?? live.label, 400)
  }, [nodeErrors, selectedNode, run.log])

  const next = threadState?.next ?? []

  return (
    <div className="stack">
      {preview && (
        <AppCard tone="info" className="app-card-preview">
          <p className="preview-line">
            {'\u25CF '}
            {preview.loading
              ? t('trace.previewLoading')
              : t('trace.previewAt', { step: step === undefined ? '?' : step })}
          </p>
          {onClearPreview && (
            <button type="button" className="link-btn" onClick={onClearPreview}>
              {t('trace.previewBack')}
            </button>
          )}
        </AppCard>
      )}
      {selectedNode && failure && (
        <AppCard tone="error">
          <h3>{t('nodeError.title', { node: selectedNode })}</h3>
          <pre className="node-error-text">{failure}</pre>
          <p className="muted small">{t('nodeError.hint')}</p>
        </AppCard>
      )}
      {selectedNode && (!failure || nodeUpdate) && (
        <AppCard>
          <h3>
            <span className="mono">{selectedNode}</span>
            {run.durations[selectedNode] !== undefined && (
              <span className="muted"> · {formatDuration(run.durations[selectedNode])}</span>
            )}
            {run.runCounts[selectedNode] > 1 && (
              <span className="muted"> · {t('inspector.ranTimes', { count: run.runCounts[selectedNode] })}</span>
            )}
          </h3>
          {nodeUpdate ? (
            <JsonView value={nodeUpdate.payload} defaultDepth={3} />
          ) : (
            <p className="muted">{t('inspector.noUpdate')}</p>
          )}
        </AppCard>
      )}

      <AppCard>
        <h3 className="app-card-head">
          {t('inspector.state')}
          {threadState?.checkpoint_id && <span className="muted mono"> · {shortStamp(threadState.checkpoint_id, 8)}</span>}
          {values && (
            <button
              type="button"
              className="link-btn app-card-copy"
              onClick={() => {
                void navigator.clipboard
                  ?.writeText(JSON.stringify(values, null, 2))
                  .then(() => {
                    setCopied(true)
                    window.setTimeout(() => setCopied(false), 1400)
                  })
                  .catch(() => {})
              }}
            >
              {copied ? t('trace.copied') : t('trace.copy')}
            </button>
          )}
        </h3>
        {values ? (
          <JsonView value={values} defaultDepth={2} />
        ) : (
          <p className="muted">{t('inspector.noState')}</p>
        )}
      </AppCard>

      {next.length > 0 && (
        <AppCard>
          <h3>{t('inspector.next')}</h3>
          <p className="chips">
            {next.map((name) => (
              <span key={name} className="chip">
                {name}
              </span>
            ))}
          </p>
        </AppCard>
      )}
    </div>
  )
}

/** What the events tab is showing. The raw stream is unreadable during a run. */
type EventFilter = 'llm' | 'all' | 'problems'

/** Keep the transcript pinned to the newest token, like a chat window. */
const STICK_THRESHOLD = 48

function EventsTab({ log, llm, active }: { log: LogEntry[]; llm: LlmBlock[]; active: boolean }) {
  const { t } = useT()
  // Default to model output: the raw stream (values echoes, every token, every
  // debug frame) is thousands of rows, and "what did the model actually say"
  // is the question people open this tab to answer.
  const [filter, setFilter] = useState<EventFilter>('llm')
  const problems = useMemo(() => log.filter((entry) => entry.isError || entry.kind === 'error'), [log])
  const paneRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLElement | null>(null)
  const stickRef = useRef(true)

  // The scroll container is the inspector body, not this list. Track whether
  // the reader is at the bottom so new tokens never yank the view away from
  // someone who scrolled up to read an earlier message.
  useEffect(() => {
    const scroller = paneRef.current?.closest('.panel-body') as HTMLElement | null
    scrollerRef.current = scroller
    if (!scroller) return
    const onScroll = () => {
      stickRef.current = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < STICK_THRESHOLD
    }
    onScroll()
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => scroller.removeEventListener('scroll', onScroll)
  }, [])

  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller || filter !== 'llm' || !stickRef.current) return
    scroller.scrollTop = scroller.scrollHeight
  }, [llm, filter])

  const filters: Array<{ key: EventFilter; label: MessageKey; count?: number }> = [
    { key: 'llm', label: 'inspector.filter.llm', count: llm.length },
    { key: 'all', label: 'inspector.filter.all', count: log.length },
    { key: 'problems', label: 'inspector.filter.problems', count: problems.length },
  ]

  return (
    <div className="events-pane" ref={paneRef}>
      <div className="event-filter-bar">
        <div className="event-filters" role="group" aria-label={t('inspector.filterLabel')}>
          {filters.map((item) => (
            <button
              key={item.key}
              type="button"
              className={filter === item.key ? 'seg is-active' : 'seg'}
              aria-pressed={filter === item.key}
              onClick={() => setFilter(item.key)}
            >
              {t(item.label)}
              {item.count !== undefined && item.count > 0 && <span className="seg-count numeric">{item.count}</span>}
            </button>
          ))}
        </div>
      </div>

      {filter === 'llm' &&
        (llm.length === 0 ? (
          <p className="muted pad">{t('inspector.emptyLlm')}</p>
        ) : (
          // Oldest first: a chat reads top to bottom, and the streaming tail
          // belongs at the bottom where the eye already is.
          <ol className="llm-log" aria-label={t('inspector.filter.llm')}>
            {llm.map((block, index) => (
              <LlmBlockRow
                key={`${block.at}-${block.node ?? 'llm'}-${index}`}
                block={block}
                streaming={active && index === llm.length - 1 && block.open !== false}
              />
            ))}
          </ol>
        ))}

      {filter === 'all' &&
        (log.length === 0 ? (
          <p className="muted pad">{t('inspector.noEvents')}</p>
        ) : (
          <ol className="event-log">
            {[...log].reverse().map((entry) => (
              <EventRow key={entry.id} entry={entry} />
            ))}
          </ol>
        ))}

      {filter === 'problems' &&
        (problems.length === 0 ? (
          <p className="muted pad">{t('inspector.noProblems')}</p>
        ) : (
          <ol className="event-log">
            {[...problems].reverse().map((entry) => (
              <EventRow key={entry.id} entry={entry} />
            ))}
          </ol>
        ))}
    </div>
  )
}

/** One node's streamed answer, laid out as a chat message. */
const LlmBlockRow = memo(function LlmBlockRow({ block, streaming }: { block: LlmBlock; streaming: boolean }) {
  const { t } = useT()
  const [copied, setCopied] = useState(false)
  const copy = () => {
    void navigator.clipboard?.writeText(block.text).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    })
  }
  // A one-letter avatar is enough to separate speakers; the full node name is
  // in the chip above the message.
  const initial = (block.node ?? 'AI').trim().charAt(0).toUpperCase() || 'A'
  return (
    <li className={`llm-block${streaming ? ' is-streaming' : ''}`}>
      <span className="llm-avatar" aria-hidden="true">
        {initial}
      </span>
      <div className="llm-body">
        <div className="llm-head">
          <span className="chip chip-sm mono">{block.node ?? 'LLM'}</span>
          <span className="event-time mono numeric">{formatClock(block.at)}</span>
          <span className="llm-chars muted numeric">{t('inspector.chars', { count: block.text.length })}</span>
          <button type="button" className="link-btn llm-copy" onClick={copy}>
            {copied ? t('trace.copied') : t('trace.copy')}
          </button>
        </div>
        <p className="llm-text">
          {block.text}
          {streaming && <span className="llm-caret" aria-hidden="true" />}
        </p>
      </div>
    </li>
  )
})

const EventRow = memo(function EventRow({ entry }: { entry: LogEntry }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const expandable = entry.payload !== undefined && entry.payload !== null
  return (
    <li className={`event event-${entry.kind}${entry.isError ? ' is-error' : ''}`}>
      <button
        type="button"
        className="event-head"
        aria-expanded={expandable || entry.payloadDropped ? open : undefined}
        onClick={() => (expandable || entry.payloadDropped) && setOpen((prev) => !prev)}
      >
        <span className="event-time mono">{formatClock(entry.at)}</span>
        {/* A failed node must not wear a checkmark. */}
        <span className="event-kind" aria-hidden="true">
          {entry.isError ? '\u2715' : KIND_GLYPH[entry.kind]}
        </span>
        <span className="sr-only">{entry.isError ? t('inspector.failed') : entry.kind.replace('-', ' ')}</span>
        <span className="event-label">{entry.label}</span>
        {entry.durationMs !== undefined && <span className="event-duration">{formatDuration(entry.durationMs)}</span>}
        {expandable && !open && <span className="event-preview">{summarize(entry.payload, 40)}</span>}
        {entry.payloadDropped && !open && <span className="event-preview muted">{t('inspector.payloadReleased')}</span>}
      </button>
      {open && expandable && (
        <div className="event-body">
          <JsonView value={entry.payload} defaultDepth={3} />
        </div>
      )}
      {entry.payloadDropped && open && (
        <p className="event-body muted small">{t('inspector.payloadReleasedNote')}</p>
      )}
    </li>
  )
})

const KIND_GLYPH: Record<LogEntry['kind'], string> = {
  meta: '•',
  'node-start': '▸',
  'node-end': '✓',
  update: '↑',
  values: '≡',
  interrupt: '⏸',
  token: '"',
  error: '✕',
  other: '·',
}

function TraceTab({
  trace,
  activeCheckpointId,
  canFork,
  truncated,
  onForkFrom,
  onInspect,
}: {
  trace: TraceRun[]
  activeCheckpointId: string | null
  /** False when there is no thread to fork, or a run is already in flight. */
  canFork: boolean
  truncated: boolean
  onForkFrom: (checkpointId: string) => void
  onInspect: (checkpointId: string) => void
}) {
  const { t } = useT()
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  if (trace.length === 0) {
    return <p className="muted pad">{t('inspector.noCheckpoints')}</p>
  }
  const holding = runHolding(trace, activeCheckpointId)
  const total = trace.reduce((sum, run) => sum + run.checkpoints.length, 0)

  return (
    <div className="trace">
      {truncated && (
        <p className="muted small pad">{t('inspector.truncated', { count: total })}</p>
      )}
      {trace.map((run, index) => {
        // The run you are inspecting stays open; older ones collapse so a
        // thread with ten runs does not read as one endless list.
        const defaultOpen = index === 0 || run === holding
        const open = !(closed[run.runId] ?? !defaultOpen)
        return (
          <section className={open ? 'trace-run is-open' : 'trace-run'} key={run.runId || index}>
            <RunHeader
              run={run}
              latest={index === 0}
              holdsActive={run === holding}
              open={open}
              onToggle={() => setClosed((prev) => ({ ...prev, [run.runId]: open }))}
            />
            {open && (
              <ol className="checkpoints">
                {run.checkpoints.map((entry, i) => {
                  const id = entry.checkpoint_id ?? entry.checkpoint?.checkpoint_id ?? ''
                  // Within a run, the older neighbour is this step's parent; the
                  // run's own first checkpoint has no parent in this list.
                  const parent = run.checkpoints[i + 1]
                  return (
                    <CheckpointRow
                      key={id}
                      entry={entry}
                      id={id}
                      parent={parent ?? null}
                      gap={run.gaps[id]}
                      isActive={id === activeCheckpointId}
                      canFork={canFork}
                      onForkFrom={onForkFrom}
                      onInspect={onInspect}
                    />
                  )
                })}
              </ol>
            )}
          </section>
        )
      })}
    </div>
  )
}

function RunHeader({
  run,
  latest,
  holdsActive,
  open,
  onToggle,
}: {
  run: TraceRun
  latest: boolean
  holdsActive: boolean
  open: boolean
  onToggle: () => void
}) {
  const { t } = useT()
  const tone = runTone(run)
  const duration = run.createdAt && run.updatedAt ? durationBetween(run.createdAt, run.updatedAt) : null
  const fullId = run.runId || t('trace.unknownRun')
  return (
    <AppTooltip title={run.error ? `${fullId}: ${run.error}` : fullId}>
      <button
        type="button"
        className="trace-run-head"
        aria-expanded={open}
        onClick={onToggle}
      >
      <span className={`trace-dot is-${tone}`} aria-hidden="true" />
      <span className="trace-run-name">
        {shortId(run.runId, 8) || t('trace.unknownRun')}
      </span>
      {latest && <span className="trace-latest">{t('trace.latestRun')}</span>}
      <AppStatusBadge variant="outlined" size="sm" tone={TRACE_TONE[tone] ?? 'neutral'}>
        {statusLabel(run, t)}
      </AppStatusBadge>
      {holdsActive && <span className="trace-here">{t('trace.here')}</span>}
      <span className="trace-meta">
        {run.checkpoints.length}
        {run.firstStep !== undefined && run.lastStep !== undefined && ` · step ${run.firstStep}–${run.lastStep}`}
        {duration !== null && ` · ${formatDuration(duration)}`}
      </span>
      <span className="trace-caret" aria-hidden="true">
        {open ? '▾' : '▸'}
      </span>
      {run.error && (
        <span className="trace-error" onClick={(event) => event.stopPropagation()}>
          {run.error}
        </span>
      )}
      {run.nodes.length > 0 && (
        <span className="trace-nodes">
          {run.nodes.slice(0, 7).map((node, i) => {
            const ms = run.nodeDurations[node]
            return (
              <span className="trace-node" key={`${node}-${i}`}>
                {node}
                {ms !== undefined && <span className="trace-node-time">{formatDuration(ms)}</span>}
              </span>
            )
          })}
          {run.nodes.length > 7 && <span className="trace-node is-more">+{run.nodes.length - 7}</span>}
        </span>
      )}
      </button>
    </AppTooltip>
  )
}

/** Colour a run like its outcome, reusing the node tone palette's meaning. */
function runTone(run: TraceRun): string {  if (run.error || run.status === 'error' || run.status === 'timeout') return 'error'
  if (run.status === 'interrupted') return 'interrupt'
  if (run.status === 'pending' || run.status === 'running') return 'running'
  if (run.orphan || run.status === 'unknown') return 'unknown'
  return 'success'
}

const RUN_STATUS_KEYS: Record<string, MessageKey> = {
  success: 'run.status.done',
  done: 'run.status.done',
  error: 'run.status.error',
  timeout: 'run.status.error',
  interrupted: 'run.status.interrupted',
  pending: 'run.status.running',
  running: 'run.status.running',
}

const TRACE_TONE: Record<string, AppStatusTone> = {
  success: 'success',
  error: 'error',
  interrupt: 'attention',
  running: 'warning',
  unknown: 'neutral',
}

function statusLabel(run: TraceRun, t: (key: MessageKey) => string): string {
  if (run.orphan || run.status === 'unknown') return t('trace.unknownRun')
  const key = RUN_STATUS_KEYS[run.status]
  return key ? t(key) : run.status
}

function durationBetween(from: string, to: string): number | null {
  const start = Date.parse(from)
  const end = Date.parse(to)
  if (Number.isNaN(start) || Number.isNaN(end)) return null
  return Math.max(0, end - start)
}

/**
 * One checkpoint, with the state delta against its parent.
 *
 * This is the trace: step N shows what step N-1 left behind plus the channels
 * this step wrote, so a value can be followed from node to node instead of
 * re-reading the whole state after every run.
 */
function CheckpointRow({
  entry,
  id,
  parent,
  gap,
  isActive,
  canFork,
  onForkFrom,
  onInspect,
}: {
  entry: ThreadState
  id: string
  parent: ThreadState | null
  /** Wall clock the step took, derived from checkpoint timestamps. */
  gap?: number
  isActive: boolean
  canFork: boolean
  onForkFrom: (checkpointId: string) => void
  onInspect?: (checkpointId: string) => void
}) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const step = (entry.metadata as { step?: number } | undefined)?.step

  const diff = useMemo(
    () => (parent ? diffValues(parent.values, entry.values) : []),
    [parent, entry.values],
  )
  const selected = diff.find((d) => d.key === activeKey) ?? null

  return (
    <li className={isActive ? 'checkpoint is-active' : 'checkpoint'}>
      <div className="checkpoint-head">
        <span className="mono">{shortStamp(id)}</span>
        {step !== undefined && (
          <span className="checkpoint-step">
            {step < 0 ? t('inspector.stepStart') : t('inspector.step', { step })}
          </span>
        )}
        <span className="muted">{formatRelative(entry.created_at)}</span>
        {gap !== undefined && <span className="checkpoint-gap">+{formatDuration(gap)}</span>}
      </div>
      <div className="checkpoint-next">
        {entry.next.length > 0 ? (
          entry.next.map((name) => (
            <span key={name} className="chip chip-sm">
              {name}
            </span>
          ))
        ) : (
          <span className="muted">{t('inspector.finished')}</span>
        )}
        {entry.interrupts.length > 0 && <span className="chip chip-sm chip-warn">{t('inspector.interruptChip')}</span>}
      </div>

      {diff.length > 0 && (
        <div className="checkpoint-delta">
          <button
            type="button"
            className="delta-toggle"
            aria-expanded={open}
            onClick={() => setOpen((prev) => !prev)}
          >
            {t('trace.changed', { count: diff.length })}
          </button>
          <span className="delta-keys">
            {diff.slice(0, 5).map((change) => (
              <button
                key={change.key}
                type="button"
                className={`chip chip-sm delta-chip delta-${change.kind}`}
                onClick={() => {
                  setActiveKey(change.key)
                  setOpen(true)
                }}
                title={summarize(change.after ?? change.before, 80)}
              >
                {change.kind === 'added' ? '+' : change.kind === 'removed' ? '\u2212' : '~'} {change.key}
              </button>
            ))}
            {diff.length > 5 && <span className="muted small">+{diff.length - 5}</span>}
          </span>
        </div>
      )}

      {open && diff.length > 0 && (
        <div className="delta-body">
          {selected ? (
            <>
              <p className="muted small">
                <span className="mono">{selected.key}</span> · {selected.kind}
              </p>
              <div className="delta-before">
                <JsonView value={{ before: selected.before, after: selected.after }} defaultDepth={3} />
              </div>
            </>
          ) : (
            <p className="muted small">{t('trace.pickField')}</p>
          )}
        </div>
      )}

      <div className="checkpoint-actions">
        {onInspect && (
          <button
            type="button"
            className="link-btn"
            onClick={() => onInspect(id)}
            disabled={!id}
            title={t('trace.inspectTitle')}
          >
            {t('trace.inspect')}
          </button>
        )}
        <button
          type="button"
          className="link-btn"
          onClick={() => onForkFrom(id)}
          disabled={!id || !canFork}
          title={canFork ? t('inspector.resumeTitle') : t('inspector.selectThreadFirst')}
        >
          {t('inspector.resumeFromHere')}
        </button>
      </div>
    </li>
  )
}

function SchemaTab({ schemas }: { schemas: AssistantSchemas | null }) {
  const { t } = useT()
  if (!schemas) return <p className="muted pad">{t('inspector.noSchemas')}</p>
  const entries = [
    ['state', schemas.state_schema],
    ['input', schemas.input_schema],
    ['output', schemas.output_schema],
    ['config', schemas.config_schema],
    ['context', schemas.context_schema],
  ] as const

  return (
    <div className="stack">
      {entries.map(([name, schema]) => (
        <AppCard key={name}>
          <h3>
            {name} <span className="muted">· {describeSchema(schema)}</span>
          </h3>
          {schema ? (
            <JsonView value={schema} defaultDepth={1} />
          ) : (
            <p className="muted">{t('inspector.notPublished')}</p>
          )}
        </AppCard>
      ))}
    </div>
  )
}

