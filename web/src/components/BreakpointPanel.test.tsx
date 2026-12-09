import { describe, expect, test, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { BreakpointPanel } from './BreakpointPanel'
import { NO_BREAKPOINTS, type Breakpoints } from '../state/useBreakpoints'

const setup = (breakpoints: Breakpoints = NO_BREAKPOINTS) => {
  const onChange = vi.fn()
  render(<BreakpointPanel nodes={['plan', 'build']} breakpoints={breakpoints} onChange={onChange} />)
  return { onChange }
}

describe('breakpoint panel', () => {
  test('checking Before pauses before that node and leaves its After alone', () => {
    const { onChange } = setup()

    fireEvent.click(screen.getByLabelText(/interrupt before plan/i))

    expect(onChange).toHaveBeenCalledWith({ before: ['plan'], after: [] })
  })

  test('checking After pauses after that node', () => {
    const { onChange } = setup()

    fireEvent.click(screen.getByLabelText(/interrupt after build/i))

    expect(onChange).toHaveBeenCalledWith({ before: [], after: ['build'] })
  })

  test('unchecking removes it again', () => {
    const { onChange } = setup({ before: ['plan'], after: [] })

    fireEvent.click(screen.getByLabelText(/interrupt before plan/i))

    expect(onChange).toHaveBeenCalledWith({ before: [], after: [] })
  })

  test('interrupt on all covers both sides of every node', () => {
    const { onChange } = setup()

    fireEvent.click(screen.getByRole('button', { name: 'Interrupt on all' }))

    expect(onChange).toHaveBeenCalledWith({ before: ['plan', 'build'], after: ['plan', 'build'] })
  })

  test('clear empties both lists, and is disabled when there is nothing to clear', () => {
    const { onChange } = setup({ before: ['plan'], after: ['build'] })

    expect(screen.getByRole('button', { name: 'Clear' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(onChange).toHaveBeenCalledWith({ before: [], after: [] })
  })

  test('the checkboxes reflect what is already configured', () => {
    setup({ before: ['plan'], after: ['plan'] })

    expect(screen.getByLabelText(/interrupt before plan/i)).toBeChecked()
    expect(screen.getByLabelText(/interrupt after plan/i)).toBeChecked()
    expect(screen.getByLabelText(/interrupt before build/i)).not.toBeChecked()
  })
})
