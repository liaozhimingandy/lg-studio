import type { ReactNode } from 'react'

export type AppStatusTone = 'neutral' | 'success' | 'warning' | 'attention' | 'error' | 'info'

export interface AppStatusBadgeProps {
  tone?: AppStatusTone
  variant?: 'tonal' | 'outlined'
  size?: 'sm' | 'md'
  children: ReactNode
  className?: string
  title?: string
}

/**
 * One textual status badge for threads, runs and interruptions.
 *
 * Colour is never the only signal: the label is always rendered, and the tone
 * only reinforces it. This is intentionally a native span driven by the token
 * sheet instead of MUI Chip: Chip is a 15 kB first-paint dependency, while these
 * badges are static labels with none of Chip's interaction behaviour.
 */
export function AppStatusBadge({
  tone = 'neutral',
  variant = 'tonal',
  size = 'md',
  children,
  className,
  title,
}: AppStatusBadgeProps) {
  const classes = [
    'app-status-badge',
    `app-status-badge--${size}`,
    `app-status-badge--${variant}`,
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <span className={classes} data-tone={tone} data-variant={variant} title={title}>
      {children}
    </span>
  )
}
