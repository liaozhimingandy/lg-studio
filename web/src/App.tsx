import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GraphCanvas } from './components/GraphCanvas'
import { Inspector, type CheckpointPreview } from './components/Inspector'
import { Resizer } from './components/Resizer'
import { RunPanel } from './components/RunPanel'
import { RunStatusAnnouncer } from './components/RunStatusAnnouncer'
import { ThreadList } from './components/ThreadList'
import { TopBar } from './components/TopBar'
import { useT } from './i18n'
import { isTerminal, type LayoutDirection } from './lib/layout'
import { useAssistants } from './state/useAssistants'
import { useBreakpoints } from './state/useBreakpoints'
import { useLocalStorage } from './state/useLocalStorage'
import { useMediaQuery } from './state/useMediaQuery'
import { useRunner } from './state/useRunner'
import { useServers } from './state/useServers'
import { useTheme } from './state/useTheme'
import { useThreads } from './state/useThreads'
import { api } from './api/client'
import { ThemeProvider } from '@mui/material/styles'
import { createAppTheme } from './theme/theme'

const SIDEBAR = { min: 220, max: 460, default: 292 }
const INSPECTOR = { min: 260, max: 620, default: 384 }

/** Below this the three columns stop fitting, and the side panels become drawers. */
const COMPACT_QUERY = '(max-width: 1023px)'

/** The server dialog is opened on demand; keep its MUI Dialog/List code out of
 * the first paint, but load it as soon as the dialog is requested. */
const ServerDialog = lazy(() =>
  import('./components/ServerDialog').then((module) => ({ default: module.ServerDialog })),
)

export default function App() {
  const servers = useServers()
  const [theme, toggleTheme] = useTheme()
  const muiTheme = useMemo(() => createAppTheme(theme), [theme])
  const { t, locale, toggle: toggleLocale } = useT()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [direction, setDirection] = useLocalStorage<LayoutDirection>('lgstudio.direction.v1', 'TB')
  const [selectedNode, setSelectedNode] = useState<string | null>(null)
  /** A checkpoint the user opened from the trace, shown instead of the newest state. */
  const [preview, setPreview] = useState<CheckpointPreview | null>(null)
  const [reloadNotice, setReloadNotice] = useState(false)

  const [sidebarWidth, setSidebarWidth] = useLocalStorage('lgstudio.sidebarWidth.v1', SIDEBAR.default)
  const [inspectorWidth, setInspectorWidth] = useLocalStorage('lgstudio.inspectorWidth.v1', INSPECTOR.default)
  const compact = useMediaQuery(COMPACT_QUERY)
  /** Which drawer is open. Only meaningful while compact. */
  const [drawer, setDrawer] = useState<'run' | 'inspect' | null>(null)

  const assistants = useAssistants(servers.connection)
  const graphId = assistants.selected?.graph_id ?? null
  const threads = useThreads(servers.connection, graphId)
  const { breakpoints, setBreakpoints } = useBreakpoints(graphId)

  /** Graph nodes a breakpoint can be set on; start/end are not runnable steps. */
  const breakpointNodes = useMemo(
    () => (assistants.graph?.nodes ?? []).map((node) => node.id).filter((id) => !isTerminal(id)),
    [assistants.graph],
  )
  const runBreaks = useMemo(
    () => ({ before: breakpoints.before, after: breakpoints.after }),
    [breakpoints],
  )
  /** Node id -> failure text, so a red node can always explain itself. */
  const nodeErrors = useMemo(() => {
    const out: Record<string, string> = {}
    for (const [node, failure] of Object.entries(threads.failures)) out[node] = failure.message
    return out
  }, [threads.failures])

  const onSettled = useCallback(() => {
    setPreview(null)
    void threads.reloadState()
    threads.refreshThreads()
  }, [threads.reloadState, threads.refreshThreads])

  /**
   * A run was accepted by the server.
   *
   * The thread list is a snapshot, so the chip beside the thread would keep
   * showing the status it had before the click (「继续执行」 included) until the
   * stream ended. Mark it busy right away and confirm against the server
   * shortly after -- the server flips the thread a moment later than the run.
   */
  const onStarted = useCallback(
    (id: string) => {
      threads.markThreadBusy(id)
      window.setTimeout(() => threads.refreshThreads(), 1200)
    },
    [threads.markThreadBusy, threads.refreshThreads],
  )

  // Switching threads drops any checkpoint preview: it belongs to the old one.
  useEffect(() => {
    setPreview(null)
  }, [threads.threadId])

  const inspectCheckpoint = useCallback(
    async (checkpointId: string) => {
      const conn = servers.connection
      const threadId = threads.threadId
      if (!conn || !threadId) return
      setPreview({ checkpointId, state: null, loading: true })
      try {
        const state = await api.threadStateAt(conn, threadId, checkpointId)
        setPreview({ checkpointId, state, loading: false })
      } catch {
        // The checkpoint may have been pruned; say nothing rather than lie.
        setPreview({ checkpointId, state: null, loading: false })
      }
    },
    [servers.connection, threads.threadId],
  )

  const runner = useRunner(
    servers.connection,
    assistants.selected?.assistant_id ?? null,
    threads.threadId,
    onSettled,
    onStarted,
  )

  /**
   * Breakpoints to send when continuing a parked run.
   *
   * `interrupt_before` is evaluated against the node that is about to execute,
   * and a parked thread's `next` *is* that node -- so re-sending it would stop
   * again on the spot and look like the button did nothing. Drop the nodes we
   * are currently sitting on; the other breakpoints still apply.
   */
  const continueBreaks = useMemo(
    () => ({
      before: runBreaks.before.filter((name) => !runner.run.pausedNext.includes(name)),
      after: runBreaks.after,
    }),
    [runBreaks, runner.run.pausedNext],
  )

  // Switching graphs or threads starts a clean slate on the canvas.
  const lastThread = useRef<string | null>(null)
  useEffect(() => {
    if (lastThread.current === threads.threadId) return
    lastThread.current = threads.threadId
    runner.reset()
    setSelectedNode(null)
  }, [threads.threadId, runner.reset])

  // Show a persisted thread's state before it has been run in this session.
  // Once a run has produced events, those win -- otherwise refreshing the
  // thread after a run would wipe the colours you just watched appear.
  const hasLiveRun = runner.run.log.length > 0
  const threadStatus = threads.threads.find((thread) => thread.thread_id === threads.threadId)?.status
  useEffect(() => {
    if (hasLiveRun || runner.isActive || !threads.state) return
    runner.hydrate(
      threads.state.values ?? null,
      threads.state.interrupts?.[0] ?? null,
      threads.state.next ?? [],
      threads.nodesThatRan,
      threadStatus,
      Object.keys(threads.failures),
    )
  }, [
    threads.state,
    threads.nodesThatRan,
    threads.failures,
    threadStatus,
    hasLiveRun,
    runner.isActive,
    runner.hydrate,
  ])

  useEffect(() => {
    if (assistants.reloadCount === 0) return
    setReloadNotice(true)
    const timer = window.setTimeout(() => setReloadNotice(false), 4000)
    return () => window.clearTimeout(timer)
  }, [assistants.reloadCount])

  // A drawer is a compact-mode idea; leaving one "open" while the window grows
  // would strand it as an overlay on a layout that already has room for it.
  useEffect(() => {
    if (!compact) setDrawer(null)
  }, [compact])

  useEffect(() => {
    if (!drawer) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawer(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawer])

  // While a run is in flight, the thread's status can change on the server
  // (busy -> interrupted on a breakpoint, error on a failed node) without any
  // event we can observe here. Re-read the list at a slow cadence so the left
  // panel stays honest; the final read happens in `onSettled`.
  useEffect(() => {
    if (!runner.isActive) return
    const timer = window.setInterval(() => threads.refreshThreads(), 3000)
    return () => window.clearInterval(timer)
  }, [runner.isActive, threads.refreshThreads])

  const handleRun = useCallback(
    async (input: Record<string, unknown> | null) => {
      const threadId = threads.threadId ?? (await threads.createThread({ graph_id: graphId ?? undefined }))
      if (!threadId) return
      // Claim the thread before starting, so the clean-slate effect above does
      // not reset the run we are about to launch.
      lastThread.current = threadId
      if (compact) setDrawer(null)
      await runner.start({ input, threadId, interruptBefore: runBreaks.before, interruptAfter: runBreaks.after })
    },
    [threads.threadId, threads.createThread, graphId, runner.start, compact, runBreaks],
  )

  const handleFork = useCallback(
    (checkpointId: string) => {
      if (compact) setDrawer(null)
      void runner.start({
        input: null,
        checkpointId,
        interruptBefore: runBreaks.before,
        interruptAfter: runBreaks.after,
      })
    },
    [runner.start, compact, runBreaks],
  )

  // Cmd/Ctrl+Enter runs, from anywhere -- except while the graph is parked
  // (on an interrupt or a breakpoint), where "run" would restart it from START.
  const parked = !runner.isActive && runner.run.status === 'interrupted'
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && !runner.isActive && !parked) {
        document.querySelector<HTMLButtonElement>('[data-action="run"]')?.click()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [runner.isActive, parked])

  // A static build has no server to discover, so an empty list is the first
  // thing a new user meets. Open the dialog for them instead of a dead canvas.
  // Keyed on the count, so closing it without adding anything does not loop.
  useEffect(() => {
    if (servers.bootstrapped && servers.servers.length === 0) setDialogOpen(true)
  }, [servers.bootstrapped, servers.servers.length])

  const offline = servers.status === 'offline'

  const layoutStyle = compact
    ? undefined
    : {
        gridTemplateColumns: `${sidebarWidth}px var(--resizer-w) minmax(0, 1fr) var(--resizer-w) ${inspectorWidth}px`,
      }

  return (
    <ThemeProvider theme={muiTheme}>
      <div className="app" data-compact={compact ? 'true' : undefined}>
      <TopBar
        servers={servers.servers}
        activeId={servers.activeId}
        status={servers.status}
        info={servers.info}
        assistants={assistants.assistants}
        selectedAssistantId={assistants.selected?.assistant_id ?? null}
        direction={direction}
        theme={theme}
        locale={locale}
        reloadNotice={reloadNotice}
        compact={compact}
        openDrawer={drawer}
        onToggleDrawer={(which) => setDrawer((prev) => (prev === which ? null : which))}
        onSelectServer={servers.selectServer}
        onSelectAssistant={assistants.select}
        onManageServers={() => setDialogOpen(true)}
        onToggleDirection={() => setDirection(direction === 'TB' ? 'LR' : 'TB')}
        onToggleTheme={toggleTheme}
        onToggleLanguage={toggleLocale}
      />

      {offline && (
        <div className="banner banner-error">
          <span>
            {t('app.cannotReach')} <code>{servers.active?.url}</code>. {servers.error}
          </span>
          <span className="muted">{t('app.offlineHint')}</span>
        </div>
      )}
      {!servers.active && servers.bootstrapped && (
        <div className="banner">
          <span>{t('app.noServer')}</span>
          <button type="button" className="link-btn" onClick={() => setDialogOpen(true)}>
            {t('app.addOne')}
          </button>
        </div>
      )}

      <RunStatusAnnouncer run={runner.run} />

      <main className="layout" style={layoutStyle}>
        <div className={`sidebar${drawer === 'run' ? ' is-open' : ''}`} aria-hidden={compact && drawer !== 'run'}>
          <RunPanel
            schemas={assistants.schemas}
            run={runner.run}
            isActive={runner.isActive}
            hasThread={Boolean(threads.threadId)}
            parked={parked}
            disabled={!assistants.selected || offline}
            nodes={breakpointNodes}
            breakpoints={breakpoints}
            onChangeBreakpoints={setBreakpoints}
            onRun={(input) => void handleRun(input)}
            onResume={(value) => void runner.resume(value, continueBreaks)}
            onContinue={() => void runner.continueRun(continueBreaks)}
            onCancel={() => void runner.cancel()}
            onNewThread={() => void threads.createThread({ graph_id: graphId ?? undefined })}
          />
          <ThreadList
            threads={threads.threads}
            activeId={threads.threadId}
            onSelect={(id) => {
              threads.selectThread(id)
              if (compact) setDrawer(null)
            }}
            onDelete={(id) => void threads.deleteThread(id)}
            error={threads.error}
            hasMore={threads.hasMoreThreads}
            loadingMore={threads.loadingMore}
            onLoadMore={() => void threads.loadMoreThreads()}
            onRefresh={threads.refreshThreads}
          />
        </div>

        {!compact && (
          <Resizer
            label={t('resizer.runPanel')}
            width={sidebarWidth}
            min={SIDEBAR.min}
            max={SIDEBAR.max}
            direction={1}
            onResize={setSidebarWidth}
            onReset={() => setSidebarWidth(SIDEBAR.default)}
          />
        )}

        <div className="canvas">
          {assistants.error && !assistants.graph ? (
            <div className="canvas-empty">
              <p>{t('canvas.loadFailed')}</p>
              <p className="muted">{assistants.error}</p>
            </div>
          ) : (
            <GraphCanvas
              graph={assistants.graph}
              statuses={runner.run.statuses}
              runCounts={runner.run.runCounts}
              durations={runner.run.durations}
              direction={direction}
              selectedNode={selectedNode}
              theme={theme}
              breakpoints={breakpoints}
              pausedNext={runner.run.status === 'interrupted' ? runner.run.pausedNext : []}
              onContinue={
                // Only a static park can be continued this way; a node that
                // raised interrupt() is waiting for an answer, not a nudge.
                runner.run.status === 'interrupted' && !runner.run.interrupt && !runner.isActive
                  ? () => void runner.continueRun(continueBreaks)
                  : undefined
              }
              onSelectNode={setSelectedNode}
              nodeErrors={nodeErrors}
            />
          )}
        </div>

        {!compact && (
          <Resizer
            label={t('resizer.inspector')}
            width={inspectorWidth}
            min={INSPECTOR.min}
            max={INSPECTOR.max}
            direction={-1}
            onResize={setInspectorWidth}
            onReset={() => setInspectorWidth(INSPECTOR.default)}
          />
        )}

        <div
          className={`inspector-slot${drawer === 'inspect' ? ' is-open' : ''}`}
          aria-hidden={compact && drawer !== 'inspect'}
        >
          <Inspector
            run={runner.run}
            threadState={threads.state}
            history={threads.history}
            schemas={assistants.schemas}
            selectedNode={selectedNode}
            activeCheckpointId={threads.state?.checkpoint_id ?? null}
            canFork={Boolean(threads.threadId) && !runner.isActive}
            historyTruncated={threads.historyTruncated}
            nodeErrors={nodeErrors}
            runs={threads.runs}
            preview={preview}
            onInspectCheckpoint={(id) => void inspectCheckpoint(id)}
            onClearPreview={() => setPreview(null)}
            onForkFrom={handleFork}
          />
        </div>

        {compact && drawer && <div className="drawer-backdrop" onClick={() => setDrawer(null)} />}
      </main>

      {dialogOpen && (
        <Suspense fallback={null}>
          <ServerDialog
            open={dialogOpen}
            servers={servers.servers}
            activeId={servers.activeId}
            onClose={() => setDialogOpen(false)}
            onAdd={(url, apiKey) => servers.addServer(url, apiKey)}
            onRemove={servers.removeServer}
            onSelect={servers.selectServer}
          />
        </Suspense>
      )}
      </div>
    </ThemeProvider>
  )
}
