// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import type { PluginEntry } from '@hermes/plugin-sdk'

import plugin from '../src/plugin.tsx'
import { fakeBackend } from './support/fake-backend.ts'

it('adds the Memory page and its sidebar entry at one path, styled while the plugin runs', () => {
  const entries: PluginEntry[] = []
  const disposers: (() => void)[] = []
  plugin.register({
    rest: fakeBackend([]).rest,
    onDispose: (dispose) => {
      disposers.push(dispose)
    },
    registerMany: (added) => {
      entries.push(...added)
    },
  })
  const [page, nav] = entries
  expect(page?.data['path']).toBe(nav?.data['path'])
  expect(nav?.data['label']).toBe('Memory')
  render(page?.render?.())
  expect(screen.getByRole('heading', { name: 'Memory' })).toBeInstanceOf(HTMLElement)
  const styled = (): boolean =>
    [...document.querySelectorAll('style')].some((style) =>
      style.textContent.includes('.honcho-browser'),
    )
  expect(styled()).toBe(true)
  for (const dispose of disposers) dispose()
  expect(styled()).toBe(false)
})
