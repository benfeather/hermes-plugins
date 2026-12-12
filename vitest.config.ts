import { readdirSync } from 'node:fs'

import { defineConfig } from 'vitest/config'
import type { TestProjectInlineConfiguration } from 'vitest/config'

const plugins = readdirSync(new URL('plugins', import.meta.url))

const plugin = (name: string): TestProjectInlineConfiguration => ({
  extends: true,
  test: {
    name,
    include: [`plugins/${name}/tests/**/*.test.{ts,tsx}`],
    setupFiles: [`plugins/${name}/tests/support/setup.ts`],
  },
})

export default defineConfig({
  resolve: {
    alias: { '@hermes/plugin-sdk': '@hermes-plugins/ui/testing' },
  },
  test: {
    projects: [
      ...plugins.map((name) => plugin(name)),
      {
        extends: true,
        test: {
          name: 'ui',
          include: ['packages/ui/**/*.test.{ts,tsx}'],
          setupFiles: ['packages/ui/tests/support/setup.ts'],
        },
      },
    ],
    environment: 'node',
    slowTestThreshold: 100,
    testTimeout: 1000,
    coverage: {
      provider: 'v8',
      include: ['{plugins,packages}/*/src/**/*.{ts,tsx}'],
      exclude: ['**/*.d.ts'],
      reporter: ['text-summary', ['text', { skipFull: true }], 'json'],
      reportsDirectory: './.tmp/coverage',
    },
  },
})
