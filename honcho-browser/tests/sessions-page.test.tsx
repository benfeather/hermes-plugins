// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, onTestFinished } from 'vitest'

import { MemoryPage } from '../src/memory-page.tsx'
import { fakeBackend, PAGE_SIZE } from './support/fake-backend.ts'
import type { FakeBackend, FakeSession, FakeWorkspace } from './support/fake-backend.ts'

const lisbon: FakeSession = {
  id: '20261003_191204_8c2f1a',
  createdAt: '2026-10-03T19:12:00Z',
  scope: 'sam-laptop',
}
const plugins: FakeSession = {
  id: '20260921_090000_b71e04',
  createdAt: '2026-09-21T09:00:00Z',
  scope: 'hermes-plugins',
}
const garden: FakeSession = { id: '20260815_174500_44d9c0', createdAt: '2026-08-15T17:45:00Z' }

const shared: FakeWorkspace = {
  key: 'w1',
  label: 'default, coder',
  defaultPeer: 'sam',
  peers: ['sam', 'hermes'],
  sessions: { sam: [lisbon, plugins, garden], hermes: [plugins] },
}

const list = (): HTMLElement => screen.getByRole('list', { name: 'Sessions' })
const rows = (): string[] =>
  within(list())
    .queryAllByRole('button')
    .filter((row) => row.textContent !== 'Load more')
    .map((row) => row.dataset['session'] ?? '')
const listed = (ids: readonly string[]): Promise<void> =>
  waitFor(() => {
    expect(rows()).toStrictEqual(ids)
  })
const sessionIds = (sessions: readonly FakeSession[]): string[] => sessions.map(({ id }) => id)
const sessionRequests = (backend: FakeBackend): string[] =>
  backend.requests.filter((path) => path.startsWith('/sessions'))

function open(hash = '', workspaces: readonly FakeWorkspace[] = [shared]): FakeBackend {
  window.history.replaceState(null, '', `/${hash}`)
  const backend = fakeBackend(workspaces)
  render(<MemoryPage rest={backend.rest} />)
  return backend
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('the Sessions sidebar', () => {
  it("shows placeholder rows, then the default peer's sessions newest first", async () => {
    open()
    expect(list().getAttribute('aria-busy')).toBe('true')
    expect(rows()).toStrictEqual([])
    await listed(sessionIds([lisbon, plugins, garden]))
    expect(list().getAttribute('aria-busy')).toBe('false')
  })

  it('appends the next page with "Load more", keeping the rows already shown', async () => {
    const user = userEvent.setup()
    const many = Array.from({ length: PAGE_SIZE + 3 }, (_, index) => ({
      id: `session-${String(1000 - index)}`,
      createdAt: '2026-10-01T00:00:00Z',
    }))
    open('', [{ ...shared, sessions: { sam: many } }])
    await listed(sessionIds(many.slice(0, PAGE_SIZE)))
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    await listed(sessionIds(many))
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
  })

  it('keeps the old rows while a scope loads, then returns to the full list from the cache', async () => {
    const user = userEvent.setup()
    const backend = open()
    await listed(sessionIds([lisbon, plugins, garden]))
    const { promise: held, resolve } = Promise.withResolvers<void>()
    backend.delays.set('/sessions?workspace=w1&peer=sam&scope=sam-laptop', held)
    const scope = screen.getByRole('group', { name: 'Scope' })
    await user.click(await within(scope).findByRole('option', { name: 'sam-laptop' }))
    expect(list().getAttribute('aria-busy')).toBe('true')
    expect(rows()).toStrictEqual(sessionIds([lisbon, plugins, garden]))
    resolve()
    await listed([lisbon.id])
    const asked = sessionRequests(backend).length
    await user.click(within(scope).getByRole('option', { name: 'All scopes' }))
    expect(rows()).toStrictEqual(sessionIds([lisbon, plugins, garden]))
    expect(sessionRequests(backend)).toHaveLength(asked)
  })

  it('narrows by date range and by text in the session ID', async () => {
    const user = userEvent.setup()
    open()
    await listed(sessionIds([lisbon, plugins, garden]))
    await user.type(screen.getByLabelText('From'), '2026-09-01')
    await listed(sessionIds([lisbon, plugins]))
    await user.type(screen.getByLabelText('To'), '2026-09-30')
    await listed([plugins.id])
    await user.clear(screen.getByLabelText('From'))
    await user.clear(screen.getByLabelText('To'))
    await user.type(screen.getByLabelText('Session ID'), '44D9')
    await listed([garden.id])
    expect(window.location.hash).toContain('q=44D9')
  })

  it("narrows the date range by the user's own days, not UTC's", async () => {
    // Node takes the time zone from TZ, and follows it as it changes
    const { env } = process
    const zone = env['TZ']
    onTestFinished(() => {
      env['TZ'] = zone
    })
    // Auckland is 13 hours ahead of UTC in October
    env['TZ'] = 'Pacific/Auckland'
    const lateOnTheSecond: FakeSession = { id: 'early-3rd', createdAt: '2026-10-02T12:30:00Z' }
    const earlyOnTheFourth: FakeSession = { id: 'early-4th', createdAt: '2026-10-03T12:00:00Z' }
    open('#/memory?from=2026-10-03&to=2026-10-03', [
      { ...shared, sessions: { sam: [earlyOnTheFourth, lateOnTheSecond] } },
    ])
    await waitFor(() => {
      expect(rows()).toStrictEqual([lateOnTheSecond.id])
    })
  })

  it('edits the filters in place, but adds a history entry for each session picked', async () => {
    const user = userEvent.setup()
    open()
    await listed(sessionIds([lisbon, plugins, garden]))
    const entries = window.history.length
    await user.type(screen.getByLabelText('Session ID'), '8c2f')
    await user.type(screen.getByLabelText('From'), '2026-10-01')
    await listed([lisbon.id])
    expect(window.location.hash).toContain('q=8c2f')
    expect(window.history.length).toBe(entries)
    await user.click(within(list()).getByRole('button', { name: /8c2f1a/u }))
    expect(window.history.length).toBe(entries + 1)
  })

  it('says when no session matches, and when the peer has none', async () => {
    const user = userEvent.setup()
    open()
    await user.type(screen.getByLabelText('Session ID'), 'nothing')
    expect(await screen.findByText('No sessions match these filters')).toBeInstanceOf(HTMLElement)
    await user.click(
      within(screen.getByRole('group', { name: 'Peer' })).getByRole('option', { name: 'hermes' }),
    )
    await user.clear(screen.getByLabelText('Session ID'))
    await listed([plugins.id])
    cleanup()
    open('#/memory?peer=nobody')
    expect(await screen.findByText('No sessions yet')).toBeInstanceOf(HTMLElement)
  })

  it('keeps the filters and the selected session in the URL, so a reload reopens them', async () => {
    const user = userEvent.setup()
    const backend = open('#/memory?scope=hermes-plugins&from=2026-09-01')
    await listed([plugins.id])
    await user.click(within(list()).getByRole('button', { name: /b71e04/u }))
    expect(window.location.hash).toContain(`session=${plugins.id}`)
    cleanup()
    render(<MemoryPage rest={backend.rest} />)
    await listed([plugins.id])
    const selected = within(list()).getByRole('button', { current: true })
    expect(selected.dataset['session']).toBe(plugins.id)
    expect(screen.getByLabelText<HTMLInputElement>('From').value).toBe('2026-09-01')
    expect(screen.getByRole('region', { name: 'Session' }).textContent).toContain(plugins.id)
  })

  it('reopens a cached view without a request, and refetches it on refresh, keeping its rows', async () => {
    const user = userEvent.setup()
    const backend = open()
    await listed(sessionIds([lisbon, plugins, garden]))
    await user.click(screen.getByRole('tab', { name: 'Dreams' }))
    const asked = backend.requests.length
    await user.click(screen.getByRole('tab', { name: 'Sessions' }))
    expect(rows()).toStrictEqual(sessionIds([lisbon, plugins, garden]))
    expect(backend.requests).toHaveLength(asked)
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(rows()).toStrictEqual(sessionIds([lisbon, plugins, garden]))
    await waitFor(() => {
      expect(sessionRequests(backend)).toHaveLength(2)
    })
    await waitFor(() => {
      expect(list().getAttribute('aria-busy')).toBe('false')
    })
  })

  it("shows a refresh's answer even when the load it interrupted answers later", async () => {
    const user = userEvent.setup()
    const samSessions = [plugins, garden]
    const backend = fakeBackend([{ ...shared, sessions: { sam: samSessions } }])
    const { promise: held, resolve } = Promise.withResolvers<void>()
    backend.delays.set('/sessions?workspace=w1&peer=sam', held)
    render(<MemoryPage rest={backend.rest} />)
    await waitFor(() => {
      expect(sessionRequests(backend)).toHaveLength(1)
    })
    samSessions.unshift(lisbon)
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    await listed(sessionIds([lisbon, plugins, garden]))
    resolve()
    await held
    await new Promise((settle) => {
      setTimeout(settle, 0)
    })
    expect(rows()).toStrictEqual(sessionIds([lisbon, plugins, garden]))
  })

  it('fetches a view revisited while it loads only once', async () => {
    const user = userEvent.setup()
    const backend = open()
    await listed(sessionIds([lisbon, plugins, garden]))
    const laptop = '/sessions?workspace=w1&peer=sam&scope=sam-laptop'
    const { promise: held, resolve } = Promise.withResolvers<void>()
    backend.delays.set(laptop, held)
    const scope = screen.getByRole('group', { name: 'Scope' })
    await user.click(await within(scope).findByRole('option', { name: 'sam-laptop' }))
    await user.click(within(scope).getByRole('option', { name: 'All scopes' }))
    await user.click(within(scope).getByRole('option', { name: 'sam-laptop' }))
    resolve()
    await listed([lisbon.id])
    expect(backend.requests.filter((path) => path === laptop)).toHaveLength(1)
  })

  it('reopens visited views without a request after leaving the page and coming back', async () => {
    const backend = open()
    await listed(sessionIds([lisbon, plugins, garden]))
    const asked = backend.requests.length
    cleanup()
    render(<MemoryPage rest={backend.rest} />)
    expect(rows()).toStrictEqual(sessionIds([lisbon, plugins, garden]))
    expect(backend.requests).toHaveLength(asked)
  })

  it('fetches nothing while idle', async () => {
    const backend = open()
    await listed(sessionIds([lisbon, plugins, garden]))
    const asked = backend.requests.length
    await new Promise((resolve) => {
      setTimeout(resolve, 50)
    })
    expect(backend.requests).toHaveLength(asked)
  })

  it("reports the backend's message when the sessions fail", async () => {
    const backend = fakeBackend([shared])
    backend.failures.set('/sessions', 'Honcho answered 500.')
    render(<MemoryPage rest={backend.rest} />)
    expect((await screen.findByRole('alert')).textContent).toBe('Honcho answered 500.')
  })
})

describe('the peer picker', () => {
  it('offers every peer of the workspace, reading each page of them', async () => {
    const peers = Array.from({ length: PAGE_SIZE + 2 }, (_, index) => `peer-${String(index)}`)
    open('', [{ ...shared, peers }])
    await waitFor(() => {
      const offered = within(screen.getByRole('group', { name: 'Peer' })).queryAllByRole('option')
      expect(offered.map((option) => option.textContent)).toStrictEqual(peers)
    })
  })
})
