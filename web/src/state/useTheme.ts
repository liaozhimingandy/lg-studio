/**
 * Light / dark palette, persisted per browser.
 *
 * The first paint already has the right palette: `web/index.html` applies the
 * stored value before React mounts, so switching does not flash the other theme.
 */
import { useCallback, useEffect } from 'react'
import { useLocalStorage } from './useLocalStorage'

export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'lgstudio.theme.v1'

function systemTheme(): Theme {
  try {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useLocalStorage<Theme>(STORAGE_KEY, systemTheme())

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const toggle = useCallback(() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light')), [setTheme])

  return [theme, toggle]
}
