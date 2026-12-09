/** Compose an input, set breakpoints, start a run, resume an interrupt, cancel. */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { AssistantSchemas, Interrupt } from '../api/types'
import type { RunState } from '../state/runReducer'
import type { Breakpoints } from '../state/useBreakpoints'
import type { MessageKey } from '../i18n/messages'
import { t as translate, useT } from '../i18n'
import { schemaFieldHints, sampleFromSchema } from '../lib/schema'
import { formatDuration } from '../lib/format'
import { BreakpointPanel } from './BreakpointPanel'
import { Icon } from './Icon'

export interface RunPanelProps {
  schemas: AssistantSchemas | null
  run: RunState
  isActive: boolean
  hasThread: boolean
  /** The graph is waiting on an interrupt; starting a run would restart it. */
  parked: boolean
  disabled: boolean
  /** Node ids the breakpoint panel can offer, terminals excluded. */
  nodes: string[]
  breakpoints: Breakpoints
  onChangeBreakpoints: (next: Breakpoints) => void
  onRun: (input: Record<string, unknown> | null) => void
  onResume: (value: unknown) => void
  onContinue: () => void
  onCancel: () => void
  onNewThread: () => void
}

const STATUS_KEY: Record<RunState['status'], MessageKey> = {
  idle: 'run.status.idle',
  starting: 'run.status.starting',
  running: 'run.status.running',
  interrupted: 'run.status.interrupted',
  done: 'run.status.done',
  error: 'run.status.error',
  cancelled: 'run.status.cancelled',
}

export function RunPanel({
  schemas,
  run,
  isActive,
  hasThread,
  parked,
  disabled,
  nodes,
  breakpoints,
  onChangeBreakpoints,
  onRun,
  onResume,
  onContinue,
  onCancel,
  onNewThread,
}: RunPanelProps) {
  const { t } = useT()
  const [text, setText] = useState('{}')
  const [touched, setTouched] = useState(false)
  const [bpOpen, setBpOpen] = useState(false)
  const lastGraph = useRef(schemas?.graph_id)

  // A different graph has a different input shape, so carrying the old JSON
  // over means the Run button quietly submits something meaningless to it.
  useEffect(() => {
    if (schemas?.graph_id === lastGraph.current) return
    lastGraph.current = schemas?.graph_id
    setTouched(false)
    setText('{}')
    setBpOpen(false)
  }, [schemas?.graph_id])

  // Start empty rather than pre-filled. LangGraph marks every field of a
  // TypedDict state as required, so a "required fields" seed would be the
  // entire state -- handing the graph a wall of empty strings that overwrite
  // whatever the nodes would have defaulted to. The field hints and the
  // template button cover discoverability instead.
  useEffect(() => {
    if (touched) return
    setText('{}')
  }, [schemas?.graph_id, touched])

  const hints = useMemo(() => schemaFieldHints(schemas?.input_schema), [schemas?.input_schema])

  const parsed = useMemo(() => parseInput(text), [text])
  // A static breakpoint parks the thread without an interrupt value, so "paused"
  // is a separate condition from `parked`.
  const pausedOnBreakpoint = !isActive && run.status === 'interrupted' && !run.interrupt  // Running while parked would start the graph again from START rather than
  // resuming it -- which silently discarded the interrupt and re-ran every node.
  const canRun = !disabled && !isActive && !parked && !pausedOnBreakpoint && parsed.ok
  const breakCount = breakpoints.before.length + breakpoints.after.length

  return (
    <section className="panel run-panel">
      <header className="panel-head">
        <h2>{t('run.title')}</h2>
        <div className="panel-head-actions">
          <button
            type="button"
            className={`icon-btn${bpOpen ? ' is-active' : ''}`}
            onClick={() => setBpOpen((prev) => !prev)}
            disabled={disabled}
            aria-expanded={bpOpen}
            aria-label={t('bp.open')}
            title={t('bp.open')}
          >
            <Icon name="pause" size={13} />
            {breakCount > 0 && <span className="bp-count">{breakCount}</span>}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onNewThread}
            disabled={disabled}
            aria-label={t('run.newThread')}
            title={t('run.newThread')}
          >
            <Icon name="plus" size={14} />
          </button>
        </div>
      </header>

      {bpOpen && (
        <BreakpointPanel nodes={nodes} breakpoints={breakpoints} onChange={onChangeBreakpoints} disabled={disabled} />
      )}

      {/* The template button sits beside the label, not inside it: nesting a
          button in a <label> folds its text into the field's accessible name,
          so the textarea announced as "Input template". */}
      <div className="field-label">
        <label htmlFor="run-input">{t('run.input')}</label>
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            setTouched(true)
            setText(JSON.stringify(sampleFromSchema(schemas?.input_schema) ?? {}, null, 2))
          }}
          disabled={!schemas?.input_schema}
          title={t('run.templateTitle')}
        >
          {t('run.template')}
        </button>
      </div>
      <textarea
        id="run-input"
        className={`code-input${parsed.ok ? '' : ' is-invalid'}`}
        spellCheck={false}
        rows={8}
        value={text}
        onChange={(event) => {
          setTouched(true)
          setText(event.target.value)
        }}
      />
      {!parsed.ok && <p className="field-error">{parsed.error}</p>}
      {parsed.ok && hints.length > 0 && (
        <p className="field-hint">
          {hints.map((hint) => (
            <button
              key={hint.name}
              type="button"
              className="hint-chip"
              title={t('run.insertField', { name: hint.name })}
              onClick={() => {
                setTouched(true)
                setText((current) => insertField(current, hint.name, hint.sample))
              }}
            >
              {hint.name}
              <span className="muted">{hint.type}</span>
            </button>
          ))}
        </p>
      )}

      <div className="run-actions">
        {isActive ? (
          <button type="button" className="btn-danger" onClick={onCancel}>
            <Icon name="stop" size={12} />
            {t('run.cancel')}
          </button>
        ) : (
          <button
            type="button"
            className="btn-primary"
            onClick={() => onRun(parsed.ok ? parsed.value : null)}
            disabled={!canRun}
            title={parked ? t('run.parkedTitle') : undefined}
          >
            <Icon name="play" size={12} />
            {hasThread ? t('run.run') : t('run.runNewThread')}
          </button>
        )}
        <RunStatusLine run={run} />
      </div>

      {parked && <p className="field-hint-note">{t('run.waitingNote')}</p>}
      {/* Breakpoints persist per graph, so one set earlier stays armed even
          with the panel closed. Say so, or a run that stops looks like a bug. */}
      {breakCount > 0 && !isActive && (
        <p className="field-hint-note">
          {t('bp.armed', {
            nodes: [
              ...breakpoints.before.map((name) => `${name} ${t('bp.before')}`),
              ...breakpoints.after.map((name) => `${name} ${t('bp.after')}`),
            ].join(' / '),
          })}
        </p>
      )}
      {run.interrupt && !isActive && <InterruptCard interrupt={run.interrupt} onResume={onResume} />}
      {pausedOnBreakpoint && <PauseCard run={run} onContinue={onContinue} />}
      {run.error && <p className="field-error run-error">{run.error}</p>}
    </section>
  )
}

function RunStatusLine({ run }: { run: RunState }) {
  const { t } = useT()
  const elapsed =
    run.startedAt !== null ? formatDuration((run.finishedAt ?? Date.now()) - run.startedAt) : ''
  return (
    <span className={`run-status run-status-${run.status}`}>
      <span className="dot" />
      {t(STATUS_KEY[run.status])}
      {elapsed && <span className="muted"> · {elapsed}</span>}
    </span>
  )
}

/**
 * A static breakpoint parked the run: no question was asked, so there is
 * nothing to answer -- just a Continue that carries the same breakpoints on.
 */
function PauseCard({ run, onContinue }: { run: RunState; onContinue: () => void }) {
  const { t } = useT()
  return (
    <div className="bp-pause">
      <div className="interrupt-head">
        <span className="interrupt-badge">{t('run.interruptBadge')}</span>
        <span>{t('bp.pausedGeneric')}</span>
      </div>
      {run.pausedNext.length > 0 && (
        <p className="chips">
          {run.pausedNext.map((name) => (
            <span key={name} className="chip chip-sm">
              {name}
            </span>
          ))}
        </p>
      )}
      <div className="bp-pause-actions">
        <button type="button" className="btn-primary" onClick={onContinue}>
          <Icon name="play" size={12} />
          {t('bp.continue')}
        </button>
      </div>
    </div>
  )
}

/**
 * An interrupt is the graph asking a question. Render whatever the node passed
 * to `interrupt()`; if it looks like a list of options, offer them as buttons.
 */
function InterruptCard({ interrupt, onResume }: { interrupt: Interrupt; onResume: (value: unknown) => void }) {
  const { t } = useT()
  const [reply, setReply] = useState('')
  const value = interrupt.value
  const record = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null
  const question = typeof record?.question === 'string' ? record.question : null
  const options = Array.isArray(record?.options) ? (record.options as unknown[]) : null

  return (
    <div className="interrupt-card">
      <div className="interrupt-head">
        <span className="interrupt-badge">{t('run.interruptBadge')}</span>
        <span>{t('run.waitingForInput')}</span>
      </div>
      {question ? <p className="interrupt-question">{question}</p> : <pre className="interrupt-raw">{stringify(value)}</pre>}

      {options && (
        <div className="interrupt-options">
          {options.map((option, index) => (
            <button key={index} type="button" className="btn-secondary" onClick={() => onResume(option)}>
              {String(option)}
            </button>
          ))}
        </div>
      )}

      <form
        className="interrupt-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (!reply.trim()) return
          onResume(coerce(reply))
          setReply('')
        }}
      >
        <input
          type="text"
          value={reply}
          placeholder={t('run.resumePlaceholder')}
          onChange={(event) => setReply(event.target.value)}
        />
        <button type="submit" className="btn-primary" disabled={!reply.trim()}>
          {t('run.resume')}
        </button>
      </form>
    </div>
  )
}

/** Add one field to the JSON in the box, keeping whatever is already there. */
export function insertField(current: string, name: string, sample: unknown): string {
  const parsed = parseInput(current)
  const base = parsed.ok && parsed.value ? parsed.value : {}
  if (name in base) {
    const { [name]: _removed, ...rest } = base
    return JSON.stringify(rest, null, 2)
  }
  return JSON.stringify({ ...base, [name]: sample }, null, 2)
}

type ParseResult =
  | { ok: true; value: Record<string, unknown> | null }
  | { ok: false; error: string }

export function parseInput(text: string): ParseResult {
  const trimmed = text.trim()
  // An empty box means "no input", which is how you resume a thread that
  // already holds state.
  if (trimmed === '') return { ok: true, value: null }
  try {
    const value = JSON.parse(trimmed)
    if (value === null) return { ok: true, value: null }
    if (typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, error: translate('run.inputMustBeObject') }
    }
    return { ok: true, value: value as Record<string, unknown> }
  } catch (err) {
    const detail = err instanceof Error ? `: ${err.message}` : ''
    return { ok: false, error: `${translate('run.invalidJson')}${detail}` }
  }
}

/** Let a typed reply be a number or boolean when it obviously is one. */
function coerce(text: string): unknown {
  const trimmed = text.trim()
  if (trimmed === 'true') return true
  if (trimmed === 'false') return false
  if (trimmed === 'null') return null
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed)
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return JSON.parse(trimmed)
    } catch {
      return trimmed
    }
  }
  return trimmed
}

function stringify(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}
