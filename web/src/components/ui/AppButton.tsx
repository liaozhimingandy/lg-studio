import Button, { type ButtonProps } from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'

export interface AppButtonProps extends ButtonProps {
  /** Keeps the button width stable and blocks clicks while work is in flight. */
  loading?: boolean
}

/**
 * MUI Button with the project's M3 emphasis rules from the theme.
 * `color="secondary"` is the tonal variant; `color="error"` is destructive.
 */
export function AppButton({ loading = false, disabled, startIcon, children, ...rest }: AppButtonProps) {
  return (
    <Button
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      startIcon={loading ? <CircularProgress size={14} color="inherit" /> : startIcon}
    >
      {children}
    </Button>
  )
}
