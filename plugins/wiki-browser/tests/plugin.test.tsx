// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import type { PluginEntry } from '@hermes/plugin-sdk'

import plugin from '../src/plugin.tsx'
import { fakeWiki } from './support/fake-wiki.ts'

it('adds a wiki page and its sidebar entry at one path, styled while the plugin runs', async () => {
  const entries: PluginEntry[] = []
  const disposers: (() => void)[] = []
  plugin.register({
    rest: fakeWiki({ 'index.md': 'Home' }).rest,
    onDispose: (dispose) => {
      disposers.push(dispose)
    },
    registerMany: (added) => {
      entries.push(...added)
    },
  })
  const [page, nav] = entries
  expect(page?.data['path']).toBe(nav?.data['path'])
  render(page?.render?.())
  expect(await screen.findByText('Home')).toBeInstanceOf(HTMLElement)
  const styled = (): boolean =>
    [...document.querySelectorAll('style')].some((style) =>
      style.textContent.includes('.wiki-browser'),
    )
  expect(styled()).toBe(true)
  for (const dispose of disposers) dispose()
  expect(styled()).toBe(false)
})
