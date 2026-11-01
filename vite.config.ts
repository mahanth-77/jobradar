import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { rmSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Cloudflare Pages rejects individual files above 25 MiB. The full listing
 * catalog is published by the daily GitHub workflow and loaded from its raw
 * repository URL in production, so it must not be duplicated in the Pages
 * artifact.
 */
function excludeOversizedCatalogFromPagesBundle() {
  return {
    name: 'exclude-oversized-catalog-from-pages-bundle',
    closeBundle() {
      rmSync(resolve(process.cwd(), 'dist', 'data', 'latest-jobs.json'), { force: true })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), excludeOversizedCatalogFromPagesBundle()],
  // @ts-expect-error vitest config
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    testTimeout: 15000,
    pool: 'forks',
  },
})
