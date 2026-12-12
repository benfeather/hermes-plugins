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
  title: 'Lisbon trip',
  scope: 'sam-laptop',
  summaries: { short: 'Planned five days in Portugal.' },
}
const plugins: FakeSession = {
  id: '20260921_090000_b71e04',
  createdAt: '2026-09-21T09:00:00Z',
  title: 'Plugin review',
  scope: 'hermes-plugins',
}
const garden: FakeSession = {
  id: '20260815_174500_44d9c0',
  createdAt: '2026-08-15T17:45:00Z',
  summaries: { short: "Sam's tomatoes split.", long: 'Water deeply twice a week.' },
}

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
const filterToggle = (): HTMLElement => screen.getByRole('button', { name: /^Filters/u })
async function showFilters(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  if (filterToggle().getAttribute('aria-expanded') === 'false') await user.click(filterToggle())
}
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
    await showFilters(user)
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

  it('narrows by date range and by text in a title or summary', async () => {
    const user = userEvent.setup()
    open()
    await listed(sessionIds([lisbon, plugins, garden]))
    await showFilters(user)
    await user.type(screen.getByLabelText('From'), '2026-09-01')
    await listed(sessionIds([lisbon, plugins]))
    await user.type(screen.getByLabelText('To'), '2026-09-30')
    await listed([plugins.id])
    await user.clear(screen.getByLabelText('From'))
    await user.clear(screen.getByLabelText('To'))
    await user.type(screen.getByLabelText('Search sessions'), 'TOMATOES')
    await listed([garden.id])
    expect(window.location.hash).toContain('sessions.q=TOMATOES')
  })

  it('still opens a link from before its filters were prefixed', async () => {
    open('#/memory?scope=hermes-plugins&from=2026-09-01')
    await waitFor(() => {
      expect(rows()).toStrictEqual([plugins.id])
    })
  })

  it("narrows the date range by the user's own days, not UTC's", async () => {
    // Node takes the time zone from TZ, and follows it as it changes
    const { env } = process
    const zone = env['TZ']
    onTestFinished(() => {
      env['TZ'] = zone
    })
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
    await user.type(screen.getByLabelText('Search sessions'), 'trip')
    await showFilters(user)
    await user.type(screen.getByLabelText('From'), '2026-10-01')
    await listed([lisbon.id])
    expect(window.location.hash).toContain('sessions.q=trip')
    expect(window.history.length).toBe(entries)
    await user.click(within(list()).getByRole('button', { name: /Lisbon trip/u }))
    expect(window.history.length).toBe(entries + 1)
  })

  it('goes back from a picked session to the list, keeping the filters', async () => {
    const user = userEvent.setup()
    open('#/memory?sessions.q=trip')
    await listed([lisbon.id])
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
    await user.click(within(list()).getByRole('button', { name: /Lisbon trip/u }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(window.location.hash).not.toContain('sessions.session=')
    expect(window.location.hash).toContain('sessions.q=trip')
    expect(within(list()).queryByRole('button', { current: true })).toBeNull()
  })

  it('says when no session matches, and when the peer has none', async () => {
    const user = userEvent.setup()
    open()
    await user.type(screen.getByLabelText('Search sessions'), 'nothing')
    expect(await screen.findByText('No sessions match these filters')).toBeInstanceOf(HTMLElement)
    await user.click(
      within(screen.getByRole('group', { name: 'Peer' })).getByRole('option', { name: 'hermes' }),
    )
    await user.clear(screen.getByLabelText('Search sessions'))
    await listed([plugins.id])
    cleanup()
    open('#/memory?peer=nobody')
    expect(await screen.findByText('No sessions yet')).toBeInstanceOf(HTMLElement)
  })

  it('keeps the filters and the selected session in the URL, so a reload reopens them', async () => {
    const user = userEvent.setup()
    const backend = open('#/memory?sessions.scope=hermes-plugins&sessions.from=2026-09-01')
    await listed([plugins.id])
    await user.click(within(list()).getByRole('button', { name: /Plugin review/u }))
    expect(window.location.hash).toContain(`sessions.session=${plugins.id}`)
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
    await showFilters(user)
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

describe('the filter toggle', () => {
  const panel = (): HTMLElement => {
    const id = filterToggle().getAttribute('aria-controls') ?? ''
    const element = document.querySelector<HTMLElement>(`#${CSS.escape(id)}`)
    if (element === null) throw new Error(`no panel #${id}`)
    return element
  }

  it('hides scope and dates until it is opened, and hides them again when closed', async () => {
    const user = userEvent.setup()
    open()
    await listed(sessionIds([lisbon, plugins, garden]))
    expect(screen.getByRole('searchbox', { name: 'Search sessions' })).toBeInstanceOf(HTMLElement)
    expect(filterToggle().getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('group', { name: 'Scope' })).toBeNull()
    expect(panel().hidden).toBe(true)
    await user.click(filterToggle())
    expect(filterToggle().getAttribute('aria-expanded')).toBe('true')
    expect(within(panel()).getByRole('group', { name: 'Scope' })).toBeInstanceOf(HTMLElement)
    expect(within(panel()).getByLabelText('From')).toBeInstanceOf(HTMLElement)
    expect(within(panel()).getByLabelText('To')).toBeInstanceOf(HTMLElement)
    await user.click(filterToggle())
    expect(screen.queryByRole('group', { name: 'Scope' })).toBeNull()
  })

  it('says filters are active while closed over a set scope, and keeps them applied', async () => {
    const user = userEvent.setup()
    open()
    await listed(sessionIds([lisbon, plugins, garden]))
    const idle = filterToggle().getAttribute('aria-label')
    await showFilters(user)
    const scope = screen.getByRole('group', { name: 'Scope' })
    await user.click(await within(scope).findByRole('option', { name: 'sam-laptop' }))
    await user.click(filterToggle())
    await listed([lisbon.id])
    expect(filterToggle().getAttribute('aria-label')).not.toBe(idle)
    await user.click(filterToggle())
    await user.click(within(scope).getByRole('option', { name: 'All scopes' }))
    await user.click(filterToggle())
    await listed(sessionIds([lisbon, plugins, garden]))
    expect(filterToggle().getAttribute('aria-label')).toBe(idle)
  })

  it('says filters are active when a date range comes from the URL', async () => {
    open('#/memory?from=2026-09-01')
    await listed(sessionIds([lisbon, plugins]))
    const active = filterToggle().getAttribute('aria-label')
    cleanup()
    open('#/memory?tab=sessions')
    await listed(sessionIds([lisbon, plugins, garden]))
    expect(filterToggle().getAttribute('aria-label')).not.toBe(active)
  })

  it('stays open across tabs and sessions', async () => {
    const user = userEvent.setup()
    open()
    await listed(sessionIds([lisbon, plugins, garden]))
    await user.click(filterToggle())
    await user.click(within(list()).getByRole('button', { name: /Lisbon trip/u }))
    expect(filterToggle().getAttribute('aria-expanded')).toBe('true')
    await user.click(screen.getByRole('tab', { name: 'Dreams' }))
    await user.click(screen.getByRole('tab', { name: 'Sessions' }))
    expect(filterToggle().getAttribute('aria-expanded')).toBe('true')
    await user.click(filterToggle())
    await user.click(screen.getByRole('tab', { name: 'Dreams' }))
    await user.click(screen.getByRole('tab', { name: 'Sessions' }))
    expect(filterToggle().getAttribute('aria-expanded')).toBe('false')
  })
})

describe('a session row', () => {
  const row = (session: FakeSession): HTMLElement =>
    within(list())
      .getAllByRole('button')
      .find((button) => button.dataset['session'] === session.id) ?? list()
  const summariesAsked = (backend: FakeBackend): string[] =>
    backend.requests.filter((path) => path.startsWith('/summaries'))

  it('shows its Hermes title and start at once, and its summary once it arrives', async () => {
    const backend = fakeBackend([shared])
    const { promise: held, resolve } = Promise.withResolvers<void>()
    const ids = sessionIds([lisbon, plugins, garden]).map((id) => `id=${id}`)
    backend.delays.set(`/summaries?workspace=w1&${ids.join('&')}`, held)
    render(<MemoryPage rest={backend.rest} />)
    await listed(sessionIds([lisbon, plugins, garden]))
    const title = within(row(lisbon)).getByText('Lisbon trip')
    expect(row(lisbon).textContent).toContain('2026')
    expect(row(lisbon).textContent).not.toContain('Portugal')
    resolve()
    expect(await within(row(lisbon)).findByText(/Portugal/u)).not.toBe(title)
  })

  it('takes its start as its title when Hermes has no chat for it', async () => {
    open()
    await listed(sessionIds([lisbon, plugins, garden]))
    const start = within(row(garden)).getByText(/2026/u)
    expect(start.className).toContain('title')
    expect(await within(row(garden)).findByText("Sam's tomatoes split.")).toBeInstanceOf(
      HTMLElement,
    )
  })

  it("reads each page's summaries in one request", async () => {
    const user = userEvent.setup()
    const many = Array.from({ length: PAGE_SIZE + 3 }, (_, index) => ({
      id: `session-${String(1000 - index)}`,
      createdAt: '2026-10-01T00:00:00Z',
      summaries: { short: `Summary ${String(index)}` },
    }))
    const backend = open('', [{ ...shared, sessions: { sam: many } }])
    await listed(sessionIds(many.slice(0, PAGE_SIZE)))
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(await within(list()).findByText(`Summary ${String(PAGE_SIZE + 2)}`)).toBeInstanceOf(
      HTMLElement,
    )
    expect(summariesAsked(backend).map((path) => path.split('&id=').length - 1)).toStrictEqual([
      PAGE_SIZE,
      3,
    ])
  })

  it('searches the summaries afresh after Refresh', async () => {
    const user = userEvent.setup()
    const backend = open()
    await listed(sessionIds([lisbon, plugins, garden]))
    await user.type(screen.getByLabelText('Search sessions'), 'water')
    await listed([garden.id])
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    await waitFor(() => {
      const searches = sessionRequests(backend).filter((path) => path.includes('q=water'))
      const epochs = searches.map((path) => new URLSearchParams(path.split('?')[1]).get('epoch'))
      expect(new Set(epochs).size).toBe(2)
    })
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
