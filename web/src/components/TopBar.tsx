import type { Assistant, ServerInfo } from '../api/types'
import type { ConnectionStatus, ServerEntry } from '../state/useServers'
import type { Theme } from '../state/useTheme'
import type { Locale } from '../i18n/messages'
import { useT } from '../i18n'
import type { LayoutDirection } from '../lib/layout'
import { Icon } from './Icon'
import { AppTooltip } from './ui/AppTooltip'
import {
  Bar,
  Brand,
  BrandMark,
  BrandName,
  Field,
  FieldLabel,
  Group,
  ReloadPill,
  Select,
  Spacer,
  Status,
} from './TopBar.styled'

export interface TopBarProps {
  servers: ServerEntry[]
  activeId: string | null
  status: ConnectionStatus
  info: ServerInfo | null
  assistants: Assistant[]
  selectedAssistantId: string | null
  direction: LayoutDirection
  theme: Theme
  locale: Locale
  reloadNotice: boolean
  compact: boolean
  openDrawer: 'run' | 'inspect' | null
  onToggleDrawer: (which: 'run' | 'inspect') => void
  onSelectServer: (id: string) => void
  onSelectAssistant: (id: string) => void
  onManageServers: () => void
  onToggleDirection: () => void
  onToggleTheme: () => void
  onToggleLanguage: () => void
}

const STATUS_KEY = {
  online: 'status.online',
  offline: 'status.offline',
  checking: 'status.checking',
  unknown: 'status.unknown',
} as const

export function TopBar({
  servers,
  activeId,
  status,
  info,
  assistants,
  selectedAssistantId,
  direction,
  theme,
  locale,
  reloadNotice,
  compact,
  openDrawer,
  onToggleDrawer,
  onSelectServer,
  onSelectAssistant,
  onManageServers,
  onToggleDirection,
  onToggleTheme,
  onToggleLanguage,
}: TopBarProps) {
  const { t } = useT()
  const directionLabel = direction === 'TB' ? t('topbar.layoutHorizontal') : t('topbar.layoutVertical')
  const themeLabel = theme === 'light' ? t('app.themeToDark') : t('app.themeToLight')
  const activeServer = servers.find((server) => server.id === activeId)

  return (
    <Bar className="topbar">
      <Brand className="brand">
        <BrandMark aria-hidden="true">lg</BrandMark>
        <BrandName className="brand-name">lgStudio</BrandName>
      </Brand>

      {compact && (
        <button
          type="button"
          className={`icon-btn${openDrawer === 'run' ? ' is-active' : ''}`}
          aria-label={t('topbar.showRunPanel')}
          aria-expanded={openDrawer === 'run'}
          title={t('topbar.runPanelTitle')}
          onClick={() => onToggleDrawer('run')}
        >
          <Icon name="panelLeft" />
        </button>
      )}

      <Group className="topbar-group">
        <Field className="select-wrap">
          <FieldLabel className="select-label">{t('topbar.server')}</FieldLabel>
          <AppTooltip title={activeServer?.url}>
            <Select
              value={activeId ?? ''}
              onChange={(event) => onSelectServer(event.target.value)}
              disabled={servers.length === 0}
            >
              {servers.length === 0 && <option value="">{t('topbar.noServer')}</option>}
              {servers.map((server) => (
                <option key={server.id} value={server.id}>
                  {server.url.replace(/^https?:\/\//, '')}
                </option>
              ))}
            </Select>
          </AppTooltip>
        </Field>
        <button
          type="button"
          className="icon-btn"
          aria-label={t('topbar.manageServers')}
          title={t('topbar.manageServers')}
          onClick={onManageServers}
        >
          <Icon name="settings" />
        </button>
        <Status
          className={`status is-${status}`}
          title={info?.version ? `langgraph-api ${info.version}` : t(STATUS_KEY[status])}
        >
          <i aria-hidden="true" />
          <span className="status-text">
            {status === 'online' ? (info?.version ? `v${info.version}` : t('status.online')) : t(STATUS_KEY[status])}
          </span>
        </Status>
      </Group>

      <Group className="topbar-group">
        <Field className="select-wrap">
          <FieldLabel className="select-label">{t('topbar.graph')}</FieldLabel>
          <Select
            value={selectedAssistantId ?? ''}
            onChange={(event) => onSelectAssistant(event.target.value)}
            disabled={assistants.length === 0}
          >
            {assistants.length === 0 && <option value="">{t('topbar.noGraphs')}</option>}
            {assistants.map((assistant) => (
              <option key={assistant.assistant_id} value={assistant.assistant_id}>
                {assistant.graph_id}
              </option>
            ))}
          </Select>
        </Field>
        {reloadNotice && (
          <ReloadPill role="status" title={t('topbar.reloaded')}>
            {t('topbar.reloaded')}
          </ReloadPill>
        )}
      </Group>

      <Spacer className="topbar-spacer" />

      {/* Two-letter pill rather than the usual language icon: the label names
          the language you would switch *to*, which is unambiguous in both
          directions and needs no translation itself. */}
      <button
        type="button"
        className="icon-btn lang-btn"
        onClick={onToggleLanguage}
        aria-label={t('app.switchLanguage')}
        title={t('app.switchLanguage')}
        data-locale={locale}
      >
        {t('app.languageShort')}
      </button>

      <button
        type="button"
        className="icon-btn"
        onClick={onToggleTheme}
        aria-label={themeLabel}
        title={themeLabel}
      >
        <Icon name={theme === 'light' ? 'moon' : 'sun'} />
      </button>

      <button type="button" className="icon-btn" onClick={onToggleDirection} aria-label={directionLabel} title={directionLabel}>
        <Icon name={direction === 'TB' ? 'layoutVertical' : 'layoutHorizontal'} />
      </button>

      {compact && (
        <button
          type="button"
          className={`icon-btn${openDrawer === 'inspect' ? ' is-active' : ''}`}
          aria-label={t('topbar.showInspector')}
          aria-expanded={openDrawer === 'inspect'}
          title={t('topbar.inspectorTitle')}
          onClick={() => onToggleDrawer('inspect')}
        >
          <Icon name="panelRight" />
        </button>
      )}
    </Bar>
  )
}
