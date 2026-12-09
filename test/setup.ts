import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// The UI defaults to Chinese; the existing assertions are written against the
// English copy, so pin the locale before any component renders. The reducer and
// SSE suites run without a DOM, so this is guarded.
if (typeof window !== 'undefined') {
  window.localStorage.setItem('lgstudio.locale.v1', JSON.stringify('en'))
}

// Without globals: true, testing-library does not register its own auto-cleanup,
// so rendered trees pile up and every getByRole finds "multiple elements".
afterEach(cleanup)
