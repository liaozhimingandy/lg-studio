import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
// Self-hosted webfonts (no CDN): Roboto for Latin/digits, Noto Sans SC for CJK.
// Both are variable fonts, so every weight in the design tokens comes from one
// file per unicode range; Noto is split into ranges by Fontsource, and the
// browser only fetches the ranges the page actually renders.
import '@fontsource-variable/roboto'
import '@fontsource-variable/noto-sans-sc'
import '@fontsource-variable/roboto-mono'
import { LocaleProvider } from './i18n'
import './styles.css'

const container = document.getElementById('root')
if (!container) throw new Error('lgStudio: #root is missing from the page')

createRoot(container).render(
  <StrictMode>
    <LocaleProvider>
      <App />
    </LocaleProvider>
  </StrictMode>,
)
