import type { ReactNode } from 'react'

export interface AppPanelHeaderProps {
  title: ReactNode
  /** Icon buttons or other compact actions aligned to the trailing edge. */
  actions?: ReactNode
  className?: string
}

/**
 * The small panel header used above a dense tool panel.
 *
 * This is deliberately layout-only: the title is a native <h2>, and colour,
 * type and spacing come from the generated token sheet. Pulling in a second
 * typography component for one line would put MUI's Typography chunk back on
 * the first paint without improving semantics.
 */
export function AppPanelHeader({ title, actions, className }: AppPanelHeaderProps) {
  return (
    <header className={className ? `app-panel-head ${className}` : 'app-panel-head'}>
      <h2>{title}</h2>
      {actions ? <div className="app-panel-head-actions">{actions}</div> : null}
    </header>
  )
}
