import { useEffect, useState } from 'react'
import type { Thread } from '../api/types'
import { useT } from '../i18n'
import type { MessageKey } from '../i18n/messages'
import { formatRelative, shortId } from '../lib/format'
import { Icon } from './Icon'
import { AppPanelHeader } from './ui/AppPanelHeader'
import { AppStatusBadge, type AppStatusTone } from './ui/AppStatusBadge'

/** Server-reported thread status, as a label key. */
const STATUS_KEY: Partial<Record<string, MessageKey>> = {
  idle: 'threads.status.idle',
  busy: 'threads.status.busy',
  interrupted: 'threads.status.interrupted',
  error: 'threads.status.error',
}

const STATUS_TONE: Record<string, AppStatusTone> = {
  idle: 'neutral',
  busy: 'info',
  interrupted: 'attention',
  error: 'error',
}

export interface ThreadListProps {
  threads: Thread[]
  activeId: string | null
  error?: string | null
  hasMore?: boolean
  loadingMore?: boolean
  onSelect: (id: string) => void
  onDelete: (id: string) => void
  onRefresh: () => void
  onLoadMore?: () => void
}

export function ThreadList({
  threads,
  activeId,
  error,
  hasMore,
  loadingMore,
  onSelect,
  onDelete,
  onRefresh,
  onLoadMore,
}: ThreadListProps) {
  const { t } = useT()
  // Deleting a thread destroys every checkpoint in it and cannot be undone, so
  // the button asks first. Two-step in place rather than window.confirm, which
  // is easy to dismiss reflexively.
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)

  useEffect(() => {
    if (!pendingDelete) return
    const timer = window.setTimeout(() => setPendingDelete(null), 4000)
    return () => window.clearTimeout(timer)
  }, [pendingDelete])

  return (
    <section className="panel thread-panel">
      <AppPanelHeader
        title={t('threads.title')}
        actions={
          <button
            type="button"
            className="icon-btn"
            onClick={onRefresh}
            aria-label={t('threads.refresh')}
            title={t('threads.refresh')}
          >
            <Icon name="refresh" size={14} />
          </button>
        }
      />
      {error && <p className="field-error pad" role="alert">{error}</p>}
      <ul className="thread-list">
        {threads.length === 0 && <li className="muted pad">{t('threads.empty')}</li>}
        {threads.map((thread) => (
          <li key={thread.thread_id} className={thread.thread_id === activeId ? 'is-active' : ''}>
            <button type="button" className="thread-pick" onClick={() => onSelect(thread.thread_id)}>
              <span className="mono">{shortId(thread.thread_id, 10)}</span>
              <AppStatusBadge size="sm" tone={STATUS_TONE[thread.status] ?? 'neutral'}>
                {STATUS_KEY[thread.status] ? t(STATUS_KEY[thread.status]!) : thread.status}
              </AppStatusBadge>
              <span className="muted">{formatRelative(thread.updated_at)}</span>
            </button>
            {pendingDelete === thread.thread_id ? (
              <button
                type="button"
                className="link-btn danger confirm-delete"
                onClick={() => {
                  setPendingDelete(null)
                  onDelete(thread.thread_id)
                }}
              >
                {t('threads.delete')}
              </button>
            ) : (
              <button
                type="button"
                className="icon-btn icon-btn-sm danger"
                aria-label={t('threads.deleteLabel', { id: shortId(thread.thread_id, 10) })}
                title={t('threads.deleteTitle')}
                onClick={() => setPendingDelete(thread.thread_id)}
              >
                <Icon name="trash" size={13} />
              </button>
            )}
          </li>
        ))}
        {hasMore && (
          <li className="thread-more">
            <button type="button" className="link-btn" onClick={onLoadMore} disabled={loadingMore}>
              {loadingMore ? t('threads.loading') : t('threads.loadMore')}
            </button>
          </li>
        )}
      </ul>
    </section>
  )
}
