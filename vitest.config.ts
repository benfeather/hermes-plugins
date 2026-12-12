import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vitest/config'
import type { TestProjectInlineConfiguration } from 'vitest/config'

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
      reporter: ['text-summary', ['text', { skipFull: true }], 'json'],
      reportsDirectory: './.tmp/coverage',
    },
  },
})
