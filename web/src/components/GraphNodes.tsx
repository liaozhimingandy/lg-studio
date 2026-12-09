/** React Flow node renderers. Tone is the identity; status is the overlay. */
import { memo } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import type { GraphNodeData, NodeStatus } from '../lib/layout'
import { describeStatus } from '../lib/layout'
import { formatDuration } from '../lib/format'
import { useT } from '../i18n'
import { Icon } from './Icon'
import { AppTooltip } from './ui/AppTooltip'

/**
 * Status is also carried as a glyph, not by colour alone. A protanope sees
 * finished and failed at 1.12:1 against each other.
 */
const STATUS_GLYPH: Partial<Record<NodeStatus, string>> = {
  done: '\u2713',
  error: '\u2715',
  interrupted: '\u23F8',
  stopped: '\u25A0',
  queued: '\u2026',
}

export const GraphNodeView = memo(function GraphNodeView({ data, selected, sourcePosition, targetPosition }: NodeProps) {
  const { t } = useT()
  const node = data as GraphNodeData
  const tone = node.tone ? ` gnode-tone-${node.tone}` : ''

  return (
    <AppTooltip title={node.errorText}>
      <div
        className={`gnode gnode-${node.status}${tone}${selected ? ' is-selected' : ''}${node.paused ? ' is-paused' : ''}`}
      >
        <Handle type="target" position={targetPosition ?? Position.Top} className="gnode-handle" />
        {/* Two distinct corners rather than one dot: before/after are different
            breakpoints, and a run can be parked on either side of this node. */}
        {node.breakBefore && (
          <span
            className="gnode-bp"
            role="img"
            title={t('bp.markerBefore')}
            aria-label={t('bp.markerBefore')}
          />
        )}
        {node.breakAfter && (
          <span
            className="gnode-bp gnode-bp-after"
            role="img"
            title={t('bp.markerAfter')}
            aria-label={t('bp.markerAfter')}
          />
        )}
        <span className="gnode-label">{node.label}</span>
        {/* Parked here: a run is waiting, and one click carries it past. Drawn on
            the node so you do not have to find the panel that stopped it. */}
        {node.paused && node.onContinue && (
          <button
            type="button"
            className="gnode-play nodrag nopan"
            title={t('bp.continue')}
            aria-label={t('bp.continueHere', { node: node.label })}
            onClick={(event) => {
              event.stopPropagation()
              node.onContinue?.()
            }}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <Icon name="play" size={11} />
          </button>
        )}
        <span className="gnode-meta">
          {node.status === 'running' && <span className="gnode-spinner" aria-hidden="true" />}
          {STATUS_GLYPH[node.status] && !node.paused && (
            <span className={`gnode-glyph gnode-glyph-${node.status}`} aria-hidden="true">
              {STATUS_GLYPH[node.status]}
            </span>
          )}
          <span className="sr-only">{describeStatus(node.status)}</span>
          {node.runs > 1 && <span className="gnode-badge">&times;{node.runs}</span>}
          {node.durationMs !== undefined && <span className="gnode-duration">{formatDuration(node.durationMs)}</span>}
        </span>
        <Handle type="source" position={sourcePosition ?? Position.Bottom} className="gnode-handle" />
      </div>
    </AppTooltip>
  )
})

export const TerminalNodeView = memo(function TerminalNodeView({ data, sourcePosition, targetPosition }: NodeProps) {
  const { t } = useT()
  const node = data as GraphNodeData
  const isStart = node.terminalKind !== 'end'
  return (
    <div className={`gterm ${isStart ? 'gterm-start' : 'gterm-end'} gnode-${node.status}`}>
      {!isStart && <Handle type="target" position={targetPosition ?? Position.Top} className="gnode-handle" />}
      <span>{isStart ? t('node.start') : t('node.end')}</span>
      {isStart && <Handle type="source" position={sourcePosition ?? Position.Bottom} className="gnode-handle" />}
    </div>
  )
})
