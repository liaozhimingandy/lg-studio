import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Static single-page build for GitHub Pages.
 *
 * `base: '/lg-studio/'` matches the project-site URL
 * (https://<user>.github.io/lg-studio/), so assets resolve there directly.
 */
export default defineConfig({
  root: 'web',
  base: '/lg-studio/',
  plugins: [react()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    sourcemap: false,
  },
  server: { port: 5173 },
})
