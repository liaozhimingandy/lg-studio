import { describe, expect, test } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AppCard } from './AppCard'
import { AppPanelHeader } from './AppPanelHeader'
import { AppStatusBadge } from './AppStatusBadge'
import { AppTooltip } from './AppTooltip'

describe('AppCard', () => {
  test('renders a section with the requested semantic tone', () => {
    const { container } = render(
      <AppCard tone="error">
        <h3>Node failed</h3>
      </AppCard>,
    )
    expect(container.querySelector('section')).toHaveClass('app-card', 'app-card--error')
    expect(screen.getByRole('heading', { name: 'Node failed' })).toBeInTheDocument()
  })
})

describe('AppPanelHeader', () => {
  test('keeps the panel title as a heading and exposes its actions', () => {
    render(<AppPanelHeader title="Run" actions={<button type="button">add</button>} />)
    expect(screen.getByRole('heading', { name: 'Run' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'add' })).toBeInTheDocument()
  })
})

describe('AppStatusBadge', () => {
  test('carries the status as text and as a tone, never colour alone', () => {
    render(
      <AppStatusBadge tone="attention" variant="outlined" size="sm">
        interrupted
      </AppStatusBadge>,
    )
    const badge = screen.getByText('interrupted')
    expect(badge).toHaveAttribute('data-tone', 'attention')
    expect(badge).toHaveAttribute('data-variant', 'outlined')
    expect(badge).toHaveClass('app-status-badge--sm')
  })
})

describe('AppTooltip', () => {
  test('keeps the child aria-label and exposes the full title to assistive tech', () => {
    render(
      <AppTooltip title="http://127.0.0.1:2102/really/long/server/path">
        <button type="button" aria-label="服务器">
          S
        </button>
      </AppTooltip>,
    )
    const button = screen.getByRole('button', { name: '服务器' })
    const describedBy = button.getAttribute('aria-describedby')
    expect(describedBy).toBeTruthy()
    expect(document.getElementById(describedBy ?? '')).toHaveTextContent('http://127.0.0.1:2102/really/long/server/path')
  })

  test('renders the child unchanged when there is no title', () => {
    const { container } = render(
      <AppTooltip title="">
        <span data-test="plain">plain</span>
      </AppTooltip>,
    )
    expect(container.querySelector('[data-test="plain"]')).toBeInTheDocument()
    expect(container.querySelector('.sr-only')).toBeNull()
  })
})
