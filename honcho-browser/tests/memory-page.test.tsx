// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { MemoryPage } from '../src/memory-page.tsx'
import { fakeBackend } from './support/fake-backend.ts'
import type { FakeWorkspace } from './support/fake-backend.ts'

const shared: FakeWorkspace = {
  key: 'w1',
  label: 'default, coder',
  defaultPeer: 'sam',
  peers: ['sam', 'hermes', 'coder'],
}
const other: FakeWorkspace = { key: 'w2', label: 'work', defaultPeer: 'ben', peers: ['ben', 'bot'] }

const picker = (name: string): HTMLElement => screen.getByRole('group', { name })
const chosen = (name: string): string | null =>
  within(picker(name)).getByRole('combobox').textContent
// Waits until a picker offers exactly these choices, once its list has loaded
const offers = (name: string, choices: readonly string[]): Promise<void> =>
  waitFor(() => {
    const shown = within(picker(name)).queryAllByRole('option')
    expect(shown.map((option) => option.textContent)).toStrictEqual(choices)
  })
const selectedTab = (): string | null => screen.getByRole('tab', { selected: true }).textContent

function open(hash = ''): ReturnType<typeof fakeBackend> {
  window.history.replaceState(null, '', `/${hash}`)
  const backend = fakeBackend([shared, other])
  render(<MemoryPage rest={backend.rest} />)
  return backend
}

// Unmounts the page and opens it again at the current URL, as a reload does: with a new fetch, so
// with nothing cached
function reload(backend: ReturnType<typeof fakeBackend>): void {
  cleanup()
  render(<MemoryPage rest={(path) => backend.rest(path)} />)
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
})

describe(MemoryPage, () => {
  it('opens on one top bar of tabs and scope controls, with no title, and Sessions selected', () => {
    open()
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    const bar = screen.getByRole('tablist').closest('header')
    expect(bar, 'the tabs sit in the top bar').toBeInstanceOf(HTMLElement)
    const inBar = within(bar ?? document.body)
    for (const control of ['Workspace', 'Peer']) {
      expect(inBar.getByRole('group', { name: control })).toBeInstanceOf(HTMLElement)
    }
    expect(inBar.getByRole('button', { name: 'Refresh' })).toBeInstanceOf(HTMLElement)
    const tabs = screen.getAllByRole('tab').map((tab) => tab.textContent)
    expect(tabs).toStrictEqual(['Profile', 'Sessions', 'Conclusions', 'Dreams', 'Search'])
    expect(selectedTab()).toBe('Sessions')
  })

  it("picks the first workspace and its default peer, listing the workspace's peers", async () => {
    open()
    await offers('Workspace', ['default, coder', 'work'])
    await offers('Peer', ['sam', 'hermes', 'coder'])
    expect(chosen('Peer')).toBe('sam')
  })

  it('keeps a picked peer and tab in the URL, so a reload reopens them', async () => {
    const user = userEvent.setup()
    const backend = open()
    await offers('Peer', ['sam', 'hermes', 'coder'])
    await user.click(within(picker('Peer')).getByRole('option', { name: 'coder' }))
    await user.click(screen.getByRole('tab', { name: 'Dreams' }))
    expect(chosen('Peer')).toBe('coder')
    expect(screen.getByRole('tabpanel', { name: 'Dreams' })).toBeInstanceOf(HTMLElement)
    reload(backend)
    expect(selectedTab()).toBe('Dreams')
    expect(chosen('Peer')).toBe('coder')
  })

  it('reopens the last view when a reload lands on the bare route, but follows a URL with state', async () => {
    const user = userEvent.setup()
    const backend = open()
    await offers('Peer', shared.peers)
    await user.click(within(picker('Peer')).getByRole('option', { name: 'hermes' }))
    await user.click(screen.getByRole('tab', { name: 'Dreams' }))
    // The Webapp sends a reload of a plugin route to `#/`, and the sidebar opens the bare route
    window.history.replaceState(null, '', '/#/memory')
    reload(backend)
    expect(chosen('Peer')).toBe('hermes')
    expect(selectedTab()).toBe('Dreams')
    expect(window.location.hash).toContain('peer=hermes')
    window.history.replaceState(null, '', '/#/memory?peer=coder')
    reload(backend)
    expect(chosen('Peer')).toBe('coder')
    expect(selectedTab()).toBe('Sessions')
  })

  it('switches workspace to its own peers and default peer, and keeps it in the URL', async () => {
    const user = userEvent.setup()
    const backend = open('#/memory?peer=coder')
    await user.click(await within(picker('Workspace')).findByRole('option', { name: 'work' }))
    await offers('Peer', ['ben', 'bot'])
    expect(chosen('Peer')).toBe('ben')
    reload(backend)
    await offers('Peer', ['ben', 'bot'])
  })

  it('ignores the peers of a workspace no longer picked when they arrive late', async () => {
    const user = userEvent.setup()
    const backend = fakeBackend([shared, other])
    const { promise: late, resolve } = Promise.withResolvers<void>()
    backend.delays.set('/peers?workspace=w1', late)
    render(<MemoryPage rest={backend.rest} />)
    await user.click(await within(picker('Workspace')).findByRole('option', { name: 'work' }))
    await offers('Peer', ['ben', 'bot'])
    resolve()
    await late
    await offers('Peer', ['ben', 'bot'])
    expect(chosen('Peer')).toBe('ben')
  })

  it('opens a workspace the URL names, and falls back from one it no longer knows', async () => {
    open('#/memory?workspace=w2&tab=nowhere')
    await offers('Peer', ['ben', 'bot'])
    expect(selectedTab()).toBe('Sessions')
    reload(fakeBackend([shared]))
    await offers('Peer', ['sam', 'hermes', 'coder'])
  })

  it('moves between tabs with the arrow keys, Home and End, wrapping at either end', async () => {
    const user = userEvent.setup()
    open()
    screen.getByRole('tab', { selected: true }).focus()
    const press = async (key: string): Promise<string | null | undefined> => {
      await user.keyboard(key)
      expect(document.activeElement?.textContent).toBe(selectedTab())
      return selectedTab()
    }
    expect(await press('{ArrowRight}')).toBe('Conclusions')
    expect(await press('{End}')).toBe('Search')
    expect(await press('{ArrowRight}')).toBe('Profile')
    expect(await press('{ArrowLeft}')).toBe('Search')
    expect(await press('{Home}')).toBe('Profile')
    expect(await press('{Enter}')).toBe('Profile')
  })

  it('picks the first peer in a workspace with no default peer', async () => {
    window.history.replaceState(null, '', '/')
    render(<MemoryPage rest={fakeBackend([{ ...other, defaultPeer: null }]).rest} />)
    await offers('Peer', ['ben', 'bot'])
    expect(chosen('Peer')).toBe('ben')
  })

  it("reports the backend's message when the workspaces or peers fail", async () => {
    const backend = fakeBackend([shared])
    backend.failures.set('/peers', 'Honcho is unreachable.')
    render(<MemoryPage rest={backend.rest} />)
    expect((await screen.findByRole('alert')).textContent).toBe('Honcho is unreachable.')
    backend.failures.set('/workspaces', 'Honcho is not configured.')
    reload(backend)
    expect((await screen.findByRole('alert')).textContent).toBe('Honcho is not configured.')
  })

  it.each([
    ['502: {"detail":"Honcho is unreachable."}', 'Honcho is unreachable.'],
    ['404: {"detail":["no message"]}', '{"detail":["no message"]}'],
    ['500: Internal Server Error', 'Internal Server Error'],
    ['500: null', 'null'],
    ['500: 42', '42'],
  ])(
    "reports the backend's detail from the Webapp's failed response %s",
    async (failure, shown) => {
      const backend = fakeBackend([shared])
      backend.failures.set('/workspaces', failure)
      render(<MemoryPage rest={backend.rest} />)
      expect((await screen.findByRole('alert')).textContent).toBe(shown)
    },
  )

  it.each<[string, unknown]>([
    ['an empty error', new Error('')],
    ['a value that is no error', 'offline'],
  ])('reports %s in general terms', async (_, reason) => {
    const rest = async (): Promise<unknown> => {
      await Promise.resolve()
      throw reason
    }
    render(<MemoryPage rest={rest} />)
    expect((await screen.findByRole('alert')).textContent).toBe('Honcho could not be read.')
  })
})
