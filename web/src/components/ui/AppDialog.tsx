import { useId, type ReactNode } from 'react'
import Dialog, { type DialogProps } from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import IconButton from '@mui/material/IconButton'
import CloseIcon from '@mui/icons-material/Close'

export interface AppDialogProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  children: ReactNode
  actions?: ReactNode
  maxWidth?: DialogProps['maxWidth']
  fullWidth?: boolean
  /** Accessible name for the close icon; callers pass their translated label. */
  closeLabel?: string
}

/**
 * M3 dialog shell: 28px radius, tonal surface, focus trapping and focus
 * restoration come from MUI Dialog. Content and actions are plain slots; the
 * component does not invent a form model.
 */
export function AppDialog({
  open,
  onClose,
  title,
  children,
  actions,
  maxWidth = 'sm',
  fullWidth = true,
  closeLabel = 'Close',
}: AppDialogProps) {
  const titleId = useId()

  return (
    <Dialog open={open} onClose={onClose} maxWidth={maxWidth} fullWidth={fullWidth} aria-labelledby={titleId}>
      <DialogTitle id={titleId} className="app-dialog-title">
        <span>{title}</span>
        <IconButton aria-label={closeLabel} onClick={onClose}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent>{children}</DialogContent>
      {actions ? <DialogActions>{actions}</DialogActions> : null}
    </Dialog>
  )
}
