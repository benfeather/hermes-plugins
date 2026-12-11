import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@hermes/plugin-sdk': fileURLToPath(
        new URL('wiki-browser/tests/support/plugin-sdk.tsx', import.meta.url),
      ),
    },
  },
  test: {
    include: ['*/tests/**/*.test.{ts,tsx}'],
    environment: 'node',
    setupFiles: ['wiki-browser/tests/support/setup.ts'],
    slowTestThreshold: 100,
    testTimeout: 1000,
    coverage: {
      provider: 'v8',
      include: ['*/src/**/*.{ts,tsx}'],
      exclude: ['**/*.d.ts'],
      // A gap names its file and lines in the run's output; a full file prints nothing
      reporter: ['text-summary', ['text', { skipFull: true }], 'json'],
      reportsDirectory: './.tmp/coverage',
      thresholds: { 100: true },
    },
  },
})
