import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vitest/config'
import type { TestProjectInlineConfiguration } from 'vitest/config'

// Each plugin's tests run against its own stand-in for the Webapp's plugin SDK
const plugin = (name: string): TestProjectInlineConfiguration => ({
  extends: true,
  resolve: {
    alias: {
      '@hermes/plugin-sdk': fileURLToPath(
        new URL(`${name}/tests/support/plugin-sdk.tsx`, import.meta.url),
      ),
    },
  },
  test: {
    name,
    include: [`${name}/tests/**/*.test.{ts,tsx}`],
    setupFiles: [`${name}/tests/support/setup.ts`],
  },
})

export default defineConfig({
  test: {
    projects: [plugin('wiki-browser'), plugin('honcho-browser')],
    environment: 'node',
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
