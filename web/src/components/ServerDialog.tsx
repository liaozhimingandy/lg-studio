/** Add, pick, or forget LangGraph servers. */
import { useEffect, useRef, useState } from 'react'
import type { ServerEntry } from '../state/useServers'
import { useT } from '../i18n'
import { Icon } from './Icon'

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
  const inputRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const returnFocusTo = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) return
    // Remember where focus came from so Escape does not dump it on <body>.
    returnFocusTo.current = document.activeElement as HTMLElement | null
    inputRef.current?.focus()
    return () => returnFocusTo.current?.focus?.()
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      // `aria-modal` tells assistive tech the rest of the page is inert; it
      // does not make Tab respect that. Without this, one Tab left the dialog
      // and wandered the 41 tabbables still behind it.
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select, textarea, a[href]',
      )
      if (!focusable || focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      if (event.shiftKey && (active === first || !dialogRef.current?.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('server.title')}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2>{t('server.title')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('server.closeAria')} title={t('server.close')}>
            <Icon name="close" size={15} />
          </button>
        </div>
        <p className="muted">{t('server.intro')}</p>

        <ul className="server-list">
          {servers.map((server) => (
            <li key={server.id} className={server.id === activeId ? 'is-active' : ''}>
              <button type="button" className="server-pick" onClick={() => onSelect(server.id)}>
                <span className="mono">{server.url}</span>
                {server.apiKey && <span className="chip chip-sm">{t('server.keyChip')}</span>}
              </button>
              <button type="button" className="link-btn danger" onClick={() => onRemove(server.id)}>
                {t('server.forget')}
              </button>
            </li>
          ))}
          {servers.length === 0 && <li className="muted">{t('server.none')}</li>}
        </ul>

        <form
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
          <input
            ref={inputRef}
            type="text"
            value={url}
            placeholder="https://your-langgraph-server.example.com"
            onChange={(event) => setUrl(event.target.value)}
          />
          <input
            type="password"
            value={apiKey}
            placeholder={t('server.keyPlaceholder')}
            onChange={(event) => setApiKey(event.target.value)}
            autoComplete="off"
          />
          <button type="submit" className="btn-primary" disabled={!url.trim()}>
            {t('server.add')}
          </button>
        </form>

        <p className="muted small">{t('server.keyNote')}</p>

        <div className="modal-actions">
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t('server.close')}
          </button>
        </div>
      </div>
    </div>
  )
}
