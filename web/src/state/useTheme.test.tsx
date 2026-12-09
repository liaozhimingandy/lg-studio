import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useTheme } from './useTheme'

describe('useTheme', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
  })

  it('falls back to dark when the system preference is unreadable', () => {
    const { result } = renderHook(() => useTheme())
    expect(result.current[0]).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('clears the toggled theme to the document, and to storage', () => {
    const { result } = renderHook(() => useTheme())
    act(() => result.current[1]())
    expect(result.current[0]).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(window.localStorage.getItem('lgstudio.theme.v1')).toBe('"light"')
  })

  it('reads back the stored theme on the next mount', () => {
    window.localStorage.setItem('lgstudio.theme.v1', '"light"')
    const { result } = renderHook(() => useTheme())
    expect(result.current[0]).toBe('light')
  })
})
