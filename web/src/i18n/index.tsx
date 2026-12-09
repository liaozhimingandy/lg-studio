/**
 * Tiny i18n layer: one dictionary per locale, one provider, one `t`.
 *
 * Non-React code (the run reducer, the formatters, dagre labels) needs the
 * active locale too, so the provider also mirrors it into a module variable and
 * `t()` reads that. React components should use `useT()` so they re-render on
 * a switch; everything else calls `t()` at render/format time and is fine.
 */
import { createContext, useCallback, useContext, type ReactNode } from 'react'
import { useLocalStorage } from '../state/useLocalStorage'
import { messages, type Locale, type MessageKey } from './messages'

const STORAGE_KEY = 'lgstudio.locale.v1'

/** Chinese by default: the app is used in Chinese unless told otherwise. */
function initialLocale(): Locale {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (parsed === 'zh' || parsed === 'en') return parsed
    }
  } catch {
    // Storage disabled; fall through to the default.
  }
  return 'zh'
}

let active: Locale = initialLocale()

function format(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in vars ? String(vars[name]) : whole,
  )
}

/** Translate outside React, using the locale the provider last set. */
export function t(key: MessageKey, vars?: Record<string, string | number>): string {
  const table = messages[active] ?? messages.zh
  return format(table[key] ?? key, vars)
}

export function currentLocale(): Locale {
  return active
}

interface LocaleContextValue {
  locale: Locale
  setLocale: (locale: Locale) => void
  toggle: () => void
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: active,
  setLocale: () => {},
  toggle: () => {},
})

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useLocalStorage<Locale>(STORAGE_KEY, active)
  // Mirror it for the non-React callers. Assigning during render is safe here:
  // it is a module-level cache of the same value React is about to commit.
  active = locale

  const toggle = useCallback(() => {
    setLocale((prev) => (prev === 'zh' ? 'en' : 'zh'))
  }, [setLocale])

  return <LocaleContext.Provider value={{ locale, setLocale, toggle }}>{children}</LocaleContext.Provider>
}

export function useT() {
  const { locale, setLocale, toggle } = useContext(LocaleContext)
  const translate = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => format(messages[locale]?.[key] ?? key, vars),
    [locale],
  )
  return { locale, setLocale, toggle, t: translate }
}
