/** Add, pick, or forget LangGraph servers. */
import { useState } from 'react'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemText from '@mui/material/ListItemText'
import IconButton from '@mui/material/IconButton'
import Typography from '@mui/material/Typography'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import type { ServerEntry } from '../state/useServers'
import { useT } from '../i18n'
import { AppDialog } from './ui/AppDialog'
import { AppButton } from './ui/AppButton'
import { AppTextField } from './ui/AppTextField'

export interface ServerDialogProps {
  open: boolean
  servers: ServerEntry[]
  activeId: string | null
  onClose: () => void
  onAdd: (url: string, apiKey?: string) => void
  onRemove: (id: string) => void
  onSelect: (id: string) => void
}

export function ServerDialog({ open, servers, activeId, onClose, onAdd, onRemove, onSelect }: ServerDialogProps) {
  const { t } = useT()
  const [url, setUrl] = useState('')
  const [apiKey, setApiKey] = useState('')

  return (
    <AppDialog
      open={open}
      onClose={onClose}
      title={t('server.title')}
      closeLabel={t('server.closeAria')}
      actions={
        <>
          <AppButton variant="text" onClick={onClose}>
            {t('server.close')}
          </AppButton>
          <AppButton type="submit" form="server-form" disabled={!url.trim()}>
            {t('server.add')}
          </AppButton>
        </>
      }
    >
      <Typography variant="body2" color="text.secondary" className="server-intro">
        {t('server.intro')}
      </Typography>

      {servers.length === 0 ? (
        <Typography variant="body2" color="text.secondary" className="server-empty">
          {t('server.none')}
        </Typography>
      ) : (
        <List className="server-list" disablePadding>
          {servers.map((server) => (
            <ListItem
              key={server.id}
              disablePadding
              secondaryAction={
                <IconButton
                  edge="end"
                  size="small"
                  aria-label={t('server.removeAria', { url: server.url })}
                  title={t('server.forget')}
                  onClick={() => onRemove(server.id)}
                >
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              }
            >
              <ListItemButton selected={server.id === activeId} onClick={() => onSelect(server.id)}>
                <ListItemText
                  primary={<span className="mono">{server.url}</span>}
                  secondary={server.apiKey ? t('server.keyChip') : undefined}
                />
              </ListItemButton>
            </ListItem>
          ))}
        </List>
      )}

      <form
        id="server-form"
        className="server-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (!url.trim()) return
          onAdd(url, apiKey.trim() || undefined)
          setUrl('')
          setApiKey('')
          onClose()
        }}
      >
        <AppTextField
          label={t('server.urlLabel')}
          placeholder="https://your-langgraph-server.example.com"
          value={url}
          autoFocus
          fullWidth
          onChange={(event) => setUrl(event.target.value)}
        />
        <AppTextField
          label={t('server.keyLabel')}
          type="password"
          value={apiKey}
          autoComplete="off"
          fullWidth
          onChange={(event) => setApiKey(event.target.value)}
        />
      </form>

      <Typography variant="caption" color="text.secondary" component="p" className="server-key-note">
        {t('server.keyNote')}
      </Typography>
    </AppDialog>
  )
}
