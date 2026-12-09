/** Per-node interrupt breakpoints, modelled on LangGraph Studio's panel. */
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import type { Breakpoints } from '../state/useBreakpoints'
import { useT } from '../i18n'
import { AppButton } from './ui/AppButton'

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
              <FormControlLabel
                className="bp-check"
                control={
                  <Checkbox
                    checked={breakpoints.before.includes(node)}
                    disabled={disabled}
                    inputProps={{ 'aria-label': t('bp.beforeNode', { node }) }}
                    onChange={() => toggle('before', node)}
                  />
                }
                label={t('bp.before')}
              />
              <FormControlLabel
                className="bp-check"
                control={
                  <Checkbox
                    checked={breakpoints.after.includes(node)}
                    disabled={disabled}
                    inputProps={{ 'aria-label': t('bp.afterNode', { node }) }}
                    onChange={() => toggle('after', node)}
                  />
                }
                label={t('bp.after')}
              />
            </li>
          ))}
        </ul>
      )}
      <div className="bp-actions">
        <AppButton
          variant="text"
          size="small"
          disabled={disabled || nodes.length === 0}
          onClick={() => onChange({ before: [...nodes], after: [...nodes] })}
        >
          {t('bp.all')}
        </AppButton>
        <AppButton
          variant="text"
          size="small"
          disabled={disabled || (!breakpoints.before.length && !breakpoints.after.length)}
          onClick={() => onChange({ before: [], after: [] })}
        >
          {t('bp.clear')}
        </AppButton>
      </div>
    </div>
  )
}
