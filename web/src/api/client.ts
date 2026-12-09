/**
 * Thin client for the LangGraph server API.
 *
 * This build is a static single-page app: there is no local proxy, so every
 * request goes from the browser straight to the remote LangGraph server named
 * in `Connection.url`. That server therefore has to allow this page's origin
 * with CORS, and any API key travels in `x-api-key` from the page itself.
 */
import { readSse } from './sse'
import type {
  Assistant,
  AssistantSchemas,
  GraphJson,
  RunCreate,
  RunSummary,
  ServerInfo,
  StreamEvent,
  Thread,
  ThreadState,
} from './types'

export interface Connection {
  url: string
  apiKey?: string
}

export class ApiError extends Error {
  readonly status: number
  readonly body?: unknown
  /** Whether we never reached the server, or the server answered and refused us. */
  readonly source: 'network' | 'upstream'
  constructor(status: number, message: string, body?: unknown, source: 'network' | 'upstream' = 'upstream') {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
    this.source = source
  }

  /** True when the server answered but refused us -- bad key, no permission. */
  get isAuthFailure(): boolean {
    return this.source === 'upstream' && (this.status === 401 || this.status === 403)
  }

  /** True when we never got a usable answer from the LangGraph server at all. */
  get isUnreachable(): boolean {
    return this.source === 'network'
  }
}

function endpoint(conn: Connection, path: string): string {
  return `${conn.url}${path}`
}

function headers(conn: Connection, extra?: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = { ...extra }
  if (conn.apiKey) result['x-api-key'] = conn.apiKey
  return result
}

/** A fetch that turns a thrown TypeError (down host, DNS, CORS) into an ApiError. */
async function send(conn: Connection, path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(endpoint(conn, path), { mode: 'cors', credentials: 'omit', ...init })
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    throw new ApiError(
      0,
      `could not reach ${conn.url} (${detail}). Check the URL, and that the server allows requests from this page's origin.`,
      undefined,
      'network',
    )
  }
}

async function request<T>(conn: Connection, path: string, init: RequestInit = {}): Promise<T> {
  const response = await send(conn, path, {
    ...init,
    headers: headers(conn, {
      accept: 'application/json',
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...(init.headers as Record<string, string> | undefined),
    }),
  })
  if (!response.ok) throw await toApiError(response)
  // Not every success carries JSON. Cancel answers 202 with an empty body, and
  // calling .json() on it threw on every *successful* cancel -- which the
  // caller's catch then swallowed, so a 202, a 404 and a request that was never
  // sent all looked identical.
  return (await readBody(response)) as T
}

async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204 || response.status === 205) return undefined
  const text = await response.text()
  if (text.trim() === '') return undefined
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const text = await response.text().catch(() => '')
  let body: unknown = text
  let message = text
  try {
    body = JSON.parse(text)
    const record = body as { detail?: unknown; message?: unknown }
    const detail = record?.detail ?? record?.message
    if (typeof detail === 'string') message = detail
    else if (detail) message = JSON.stringify(detail)
  } catch {
    // Leave the raw text as the message.
  }
  return new ApiError(response.status, message || `${response.status} ${response.statusText}`, body, 'upstream')
}

const json = (value: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(value) })

export const api = {
  async health(conn: Connection): Promise<boolean> {
    const res = await send(conn, '/ok', { headers: headers(conn) })
    return res.ok
  },

  info(conn: Connection): Promise<ServerInfo> {
    return request<ServerInfo>(conn, '/info')
  },

  searchAssistants(conn: Connection, limit = 100): Promise<Assistant[]> {
    return request<Assistant[]>(conn, '/assistants/search', json({ limit, offset: 0 }))
  },

  /**
   * Graph topology. This endpoint accepts a graph name as well as a UUID,
   * unlike `/schemas`, which insists on the assistant UUID.
   */
  graph(conn: Connection, assistantId: string, xray = false): Promise<GraphJson> {
    const query = xray ? '?xray=1' : ''
    return request<GraphJson>(conn, `/assistants/${encodeURIComponent(assistantId)}/graph${query}`)
  },

  /** Requires the assistant UUID; passing a graph name returns 400. */
  schemas(conn: Connection, assistantUuid: string): Promise<AssistantSchemas> {
    return request<AssistantSchemas>(conn, `/assistants/${encodeURIComponent(assistantUuid)}/schemas`)
  },

  createThread(conn: Connection, metadata?: Record<string, unknown>): Promise<Thread> {
    return request<Thread>(conn, '/threads', json({ metadata: metadata ?? {} }))
  },

  searchThreads(conn: Connection, options: { limit?: number; offset?: number; graphId?: string } = {}): Promise<Thread[]> {
    const body: Record<string, unknown> = {
      limit: options.limit ?? 30,
      offset: options.offset ?? 0,
      sort_by: 'updated_at',
      sort_order: 'desc',
    }
    if (options.graphId) body.metadata = { graph_id: options.graphId }
    return request<Thread[]>(conn, '/threads/search', json(body))
  },

  deleteThread(conn: Connection, threadId: string): Promise<void> {
    return request<void>(conn, `/threads/${encodeURIComponent(threadId)}`, { method: 'DELETE' })
  },

  threadState(conn: Connection, threadId: string): Promise<ThreadState> {
    return request<ThreadState>(conn, `/threads/${encodeURIComponent(threadId)}/state`)
  },

  threadStateAt(conn: Connection, threadId: string, checkpointId: string): Promise<ThreadState> {
    return request<ThreadState>(
      conn,
      `/threads/${encodeURIComponent(threadId)}/state/${encodeURIComponent(checkpointId)}`,
    )
  },

  threadHistory(conn: Connection, threadId: string, limit = 50): Promise<ThreadState[]> {
    return request<ThreadState[]>(conn, `/threads/${encodeURIComponent(threadId)}/history`, json({ limit }))
  },

  /** The runs a thread has had; a thread is re-run, not overwritten. */
  threadRuns(conn: Connection, threadId: string, limit = 50): Promise<RunSummary[]> {
    return request<RunSummary[]>(
      conn,
      `/threads/${encodeURIComponent(threadId)}/runs?limit=${limit}`,
    )
  },

  /** Ask the server to stop a run. Answers 202 with an empty body on success. */
  cancelRun(conn: Connection, threadId: string, runId: string): Promise<void> {
    return request<void>(
      conn,
      `/threads/${encodeURIComponent(threadId)}/runs/${encodeURIComponent(runId)}/cancel?wait=false&action=interrupt`,
      { method: 'POST' },
    )
  },

  /**
   * Create a run without watching it.
   *
   * The run belongs to the thread, not to this tab: a stream can be dropped,
   * and the run keeps going. That is what makes "start on A, switch to B"
   * safe instead of cancelling A.
   */
  createRun(conn: Connection, threadId: string, body: RunCreate): Promise<RunSummary> {
    return request<RunSummary>(
      conn,
      `/threads/${encodeURIComponent(threadId)}/runs`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
    )
  },

  /**
   * Join a run that is already going, as a stream of its events from now on.
   * Dropping this stream only stops watching; the run is unaffected.
   */
  async *joinRun(
    conn: Connection,
    threadId: string,
    runId: string,
    signal?: AbortSignal,
  ): AsyncGenerator<StreamEvent> {
    const response = await send(
      conn,
      `/threads/${encodeURIComponent(threadId)}/runs/${encodeURIComponent(runId)}/stream`,
      { headers: headers(conn, { accept: 'text/event-stream' }), signal },
    )
    if (!response.ok) throw await toApiError(response)
    if (!response.body) throw new ApiError(500, 'the run stream returned no body')
    yield* readSse(response.body, signal)
  },

  /** Start a run and yield decoded SSE events as they arrive. */
  async *streamRun(
    conn: Connection,
    threadId: string,
    body: RunCreate,
    signal?: AbortSignal,
  ): AsyncGenerator<StreamEvent> {
    const response = await send(conn, `/threads/${encodeURIComponent(threadId)}/runs/stream`, {
      method: 'POST',
      headers: headers(conn, { 'content-type': 'application/json', accept: 'text/event-stream' }),
      body: JSON.stringify(body),
      signal,
    })
    if (!response.ok) throw await toApiError(response)
    if (!response.body) throw new ApiError(500, 'the run stream returned no body')
    yield* readSse(response.body, signal)
  },
}
