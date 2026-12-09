/**
 * The list of LangGraph servers the user knows about, and which one is live.
 *
 * There is no CLI and no local proxy in this build: the browser talks to the
 * remote server directly, so the list lives in localStorage and is the only
 * source of truth. A build can ship a default via `VITE_LG_STUDIO_SERVER`, which
 * is seeded once and then treated like any other entry.
 */
import { useCallback, useEffect, useState } from 'react'
import { api, ApiError, type Connection } from '../api/client'
import type { ServerInfo } from '../api/types'
import { useLocalStorage } from './useLocalStorage'

export interface ServerEntry {
  id: string
  url: string
  apiKey?: string
}

/** What actually goes to disk: the server list and its keys. */
interface StoredServer {
  id: string
  url: string
  apiKey?: string
}

export type ConnectionStatus = 'unknown' | 'checking' | 'online' | 'offline'

const STORAGE_KEY = 'lgstudio.servers.v2'
const ACTIVE_KEY = 'lgstudio.activeServer.v1'
const HEALTH_INTERVAL_MS = 5000

/**
 * A build-time default server, e.g. `VITE_LG_STUDIO_SERVER=https://lg.example.com`.
 *
 * Optional: without it the app opens the server dialog on first load and the
 * user types a URL, which is then remembered.
 */
const DEFAULT_SERVER: string = (import.meta.env.VITE_LG_STUDIO_SERVER as string | undefined) ?? ''

export function normalizeUrl(input: string): string {
  const trimmed = input.trim()
  if (!trimmed) return ''
  // Typing `lg.example.com` should not produce a plain-http URL on an https
  // page: the browser blocks that as mixed content, and the failure looks like
  // an unreachable server.
  const scheme = window.location.protocol === 'https:' ? 'https://' : 'http://'
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `${scheme}${trimmed}`
  try {
    return new URL(withScheme).toString().replace(/\/+$/, '')
  } catch {
    return ''
  }
}

function entryId(url: string): string {
  return url.toLowerCase()
}

export function useServers() {
  const [stored, setServers] = useLocalStorage<StoredServer[]>(STORAGE_KEY, [])
  // Shape-check on read: a hand-edited or future-version payload used to be
  // cast straight through, and the first `.url` access blanked the page.
  const servers: ServerEntry[] = (Array.isArray(stored) ? stored : []).filter(
    (entry): entry is StoredServer => Boolean(entry) && typeof entry.url === 'string' && typeof entry.id === 'string',
  )
  const [activeId, setActiveId] = useLocalStorage<string | null>(ACTIVE_KEY, null)
  const [status, setStatus] = useState<ConnectionStatus>('unknown')
  const [info, setInfo] = useState<ServerInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [bootstrapped, setBootstrapped] = useState(false)

  const addServer = useCallback(
    (rawUrl: string, apiKey?: string): ServerEntry | null => {
      const url = normalizeUrl(rawUrl)
      if (!url) return null
      const entry: ServerEntry = { id: entryId(url), url, apiKey: apiKey || undefined }
      setServers((prev) => {
        const list = Array.isArray(prev) ? prev : []
        // Re-adding an existing URL is how a key gets updated.
        const rest = list.filter((s) => s.id !== entry.id)
        return [...rest, { id: entry.id, url: entry.url, apiKey: entry.apiKey }]
      })
      setActiveId(entry.id)
      return entry
    },
    [setServers, setActiveId],
  )

  const removeServer = useCallback(
    (id: string) => {
      let remaining: StoredServer[] = []
      setServers((prev) => {
        remaining = (Array.isArray(prev) ? prev : []).filter((s) => s.id !== id)
        return remaining
      })
      // Fall through to whatever is left. Leaving activeId null while the
      // picker still rendered a name meant the top bar showed a server that
      // was not selected, with no way to re-select it from the top bar.
      setActiveId((prev) => (prev === id ? (remaining[0]?.id ?? null) : prev))
    },
    [setServers, setActiveId],
  )

  // Seed from the build-time default the first time this browser sees the app.
  useEffect(() => {
    const url = normalizeUrl(DEFAULT_SERVER)
    if (url) {
      setServers((prev) => {
        const list = Array.isArray(prev) ? prev : []
        return list.some((s) => s.id === entryId(url)) ? list : [...list, { id: entryId(url), url }]
      })
      setActiveId((prev) => prev ?? entryId(url))
    }
    setBootstrapped(true)
  }, [setServers, setActiveId])

  const active = servers.find((s) => s.id === activeId) ?? null
  const connection: Connection | null = active ? { url: active.url, apiKey: active.apiKey } : null

  // Poll health so an upstream restart is visible without a page reload.
  useEffect(() => {
    if (!connection) {
      setStatus('unknown')
      setInfo(null)
      return
    }
    let cancelled = false
    let timer: number | undefined

    const check = async () => {
      if (cancelled) return
      setStatus((prev) => (prev === 'online' ? prev : 'checking'))
      try {
        const serverInfo = await api.info(connection)
        if (cancelled) return
        setInfo(serverInfo)
        setStatus('online')
        setError(null)
      } catch (err) {
        if (cancelled) return
        setStatus('offline')
        setInfo(null)
        setError(err instanceof ApiError ? err.message : 'could not reach the server')
      } finally {
        if (!cancelled) timer = window.setTimeout(check, HEALTH_INTERVAL_MS)
      }
    }
    void check()
    return () => {
      cancelled = true
      if (timer) window.clearTimeout(timer)
    }
  }, [connection?.url, connection?.apiKey])

  return {
    servers,
    active,
    activeId,
    connection,
    status,
    info,
    error,
    bootstrapped,
    addServer,
    removeServer,
    selectServer: setActiveId,
  }
}
