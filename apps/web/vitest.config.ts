import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Unit tests of plain functions: no Nuxt, no browser. Components get their own setup when the
// first one needs a test.
export default defineConfig({
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./app', import.meta.url))
    }
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node'
  }
})
