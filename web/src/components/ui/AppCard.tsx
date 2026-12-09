import Paper, { type PaperProps } from '@mui/material/Paper'
import { alpha, useTheme } from '@mui/material/styles'

export type AppCardTone = 'default' | 'info' | 'error'

export interface AppCardProps extends Omit<PaperProps, 'variant' | 'elevation' | 'square' | 'sx'> {
  /** Info marks a contextual preview; error marks content that explains a failure. */
  tone?: AppCardTone
}

/**
 * The standard bordered surface used inside inspector panels.
 *
 * MUI Paper supplies the surface primitive; padding, radius, border and tonal
 * variants resolve from the project theme/token sheet. No page may restyle the
 * card itself: `tone` is the only visual choice it gets.
 */
export function AppCard({ tone = 'default', children, className, ...rest }: AppCardProps) {
  const theme = useTheme()
  const toneColor = tone === 'info' ? theme.palette.info.main : tone === 'error' ? theme.palette.error.main : null

  return (
    <Paper
      {...rest}
      component="section"
      elevation={0}
      variant="outlined"
      className={className ? `app-card app-card--${tone} ${className}` : `app-card app-card--${tone}`}
      sx={{
        minWidth: 0,
        padding: theme.spacing(3.5, 4),
        borderRadius: `${theme.shape.borderRadius}px`,
        border: '1px solid',
        borderColor: toneColor ? alpha(toneColor, 0.45) : theme.palette.divider,
        backgroundColor:
          tone === 'default'
            ? 'var(--surface-container-lowest)'
            : alpha(toneColor ?? theme.palette.info.main, theme.palette.mode === 'light' ? 0.06 : 0.12),
        backgroundImage: 'none',
        color: theme.palette.text.primary,
      }}
    >
      {children}
    </Paper>
  )
}
