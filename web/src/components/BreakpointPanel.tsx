/** Per-node interrupt breakpoints, modelled on LangGraph Studio's panel. */
import type { Breakpoints } from '../state/useBreakpoints'
import { useT } from '../i18n'

export interface BreakpointPanelProps {
  /** Node ids, start/end terminals already excluded. */
  nodes: string[]
  breakpoints: Breakpoints
  onChange: (next: Breakpoints) => void
  disabled?: boolean
}

export function BreakpointPanel({ nodes, breakpoints, onChange, disabled }: BreakpointPanelProps) {
  const { t } = useT()

  const toggle = (side: 'before' | 'after', node: string) => {
    const current = breakpoints[side]
    const next = current.includes(node) ? current.filter((name) => name !== node) : [...current, node]
    onChange({ ...breakpoints, [side]: next })
  }

  return (
    <div className="bp-panel">
      <p className="bp-hint">{t('bp.hint')}</p>
      {nodes.length === 0 ? (
        <p className="muted small">{t('bp.empty')}</p>
      ) : (
        <ul className="bp-list">
          {nodes.map((node) => (
            <li key={node} className="bp-row">
              <span className="bp-name mono" title={node}>
                {node}
              </span>
              <label className="bp-check">
                <input
                  type="checkbox"
                  aria-label={t('bp.beforeNode', { node })}
                  checked={breakpoints.before.includes(node)}
                  disabled={disabled}
                  onChange={() => toggle('before', node)}
                />
                {t('bp.before')}
              </label>
              <label className="bp-check">
                <input
                  type="checkbox"
                  aria-label={t('bp.afterNode', { node })}
                  checked={breakpoints.after.includes(node)}
                  disabled={disabled}
                  onChange={() => toggle('after', node)}
                />
                {t('bp.after')}
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="bp-actions">
        <button
          type="button"
          className="link-btn"
          disabled={disabled || nodes.length === 0}
          onClick={() => onChange({ before: [...nodes], after: [...nodes] })}
        >
          {t('bp.all')}
        </button>
        <button
          type="button"
          className="link-btn"
          disabled={disabled || (!breakpoints.before.length && !breakpoints.after.length)}
          onClick={() => onChange({ before: [], after: [] })}
        >
          {t('bp.clear')}
        </button>
      </div>
    </div>
  )
}
