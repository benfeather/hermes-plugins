// @vitest-environment happy-dom
import { expect, it } from 'vitest'

import type { PluginEntry } from '@hermes/plugin-sdk'

import plugin from '../src/plugin.tsx'

it('adds a page and its sidebar entry at one path, styled while the plugin runs', () => {
  const entries: PluginEntry[] = []
  const disposers: (() => void)[] = []
  plugin.register({
    rest: () => Promise.resolve({}),
    onDispose: (dispose) => {
      disposers.push(dispose)
    },
    registerMany: (added) => {
      entries.push(...added)
    },
  })
  const [page, nav] = entries
  expect(page?.data['path']).toBe(nav?.data['path'])
  expect(page?.render).toBeTypeOf('function')
  const styled = (): boolean =>
    [...document.querySelectorAll('style')].some((style) =>
      style.textContent.includes('.companions'),
    )
  expect(styled()).toBe(true)
  for (const dispose of disposers) dispose()
  expect(styled()).toBe(false)
})
