// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { MemoryPage } from '../src/memory-page.tsx'
import { fakeBackend, PAGE_SIZE } from './support/fake-backend.ts'
import type { FakeBackend, FakeConclusion, FakeWorkspace } from './support/fake-backend.ts'

const runs: FakeConclusion = {
  id: 'c-runs',
  content: 'Sam plans to run three times a week, yet skipped every run.',
  level: 'contradiction',
  observer: 'hermes',
  observed: 'sam',
  createdAt: '2026-12-01T03:22:40Z',
}
const lisbon: FakeConclusion = {
  id: 'c-lisbon',
  content: 'Sam is planning a trip to Lisbon.',
  level: 'explicit',
  observer: 'hermes',
  observed: 'sam',
  sessionId: 'lisbon',
  createdAt: '2026-10-03T19:14:00Z',
}
const bread: FakeConclusion = {
  id: 'c-bread',
  content: 'Sam bakes sourdough on weekends.',
  level: 'inductive',
  observer: 'hermes',
  observed: 'sam',
  sessionId: 'bread',
  createdAt: '2026-09-12T08:45:00Z',
}
// One sam made, about Hermes
const trams: FakeConclusion = {
  id: 'c-trams',
  content: 'Hermes knows the Lisbon trams.',
  level: 'explicit',
  observer: 'sam',
  observed: 'hermes',
  sessionId: 'lisbon',
  createdAt: '2026-10-03T19:20:00Z',
}

const shared: FakeWorkspace = {
  key: 'w1',
  label: 'default, coder',
  defaultPeer: 'sam',
  peers: ['sam', 'hermes'],
  sessions: {
    sam: [
      { id: 'lisbon', createdAt: '2026-10-03T19:12:00Z', title: 'Lisbon trip' },
      { id: 'bread', createdAt: '2026-09-12T08:40:00Z' },
    ],
  },
  conclusions: [runs, trams, lisbon, bread],
}
const ABOUT_SAM = [runs.id, lisbon.id, bread.id]

const list = (): HTMLElement => screen.getByRole('list', { name: 'Conclusions' })
const rowButtons = (): HTMLElement[] =>
  within(list())
    .queryAllByRole('button')
    .filter((row) => row.textContent !== 'Load more')
const rows = (): string[] => rowButtons().map((row) => row.dataset['conclusion'] ?? '')
const listed = (ids: readonly string[]): Promise<void> =>
  waitFor(() => {
    expect(rows()).toStrictEqual(ids)
  })
const filterToggle = (): HTMLElement => screen.getByRole('button', { name: /^Filters/u })
const conclusionRequests = (backend: FakeBackend): string[] =>
  backend.requests.filter((path) => path.startsWith('/conclusions'))
const option = (group: string, name: string): Promise<HTMLElement> =>
  within(screen.getByRole('group', { name: group })).findByRole('option', { name })

function open(hash = '#/memory?tab=conclusions', workspaces = [shared]): FakeBackend {
  window.history.replaceState(null, '', `/${hash}`)
  const backend = fakeBackend(workspaces)
  render(<MemoryPage rest={backend.rest} />)
  return backend
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('the Conclusions sidebar', () => {
  it('shows placeholder rows, then the conclusions about the peer, newest first', async () => {
    open()
    expect(list().getAttribute('aria-busy')).toBe('true')
    expect(rows()).toStrictEqual([])
    await listed(ABOUT_SAM)
    expect(list().getAttribute('aria-busy')).toBe('false')
  })

  it('shows each conclusion with its level, its direction and its date', async () => {
    open()
    await listed(ABOUT_SAM)
    const [row] = rowButtons()
    expect(row?.textContent).toContain(runs.content)
    expect(row?.textContent).toContain('contradiction')
    expect(row?.textContent).toContain('hermes → sam')
    expect(row?.textContent).toContain('2026')
  })

  it('appends the next page with "Load more"', async () => {
    const user = userEvent.setup()
    const many = Array.from({ length: PAGE_SIZE + 2 }, (_, index) => ({
      ...lisbon,
      id: `c-${String(index)}`,
    }))
    open(undefined, [{ ...shared, conclusions: many }])
    await listed(many.slice(0, PAGE_SIZE).map(({ id }) => id))
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    await listed(many.map(({ id }) => id))
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
  })

  it('narrows by level, and shows the filter dot once the panel closes', async () => {
    const user = userEvent.setup()
    open()
    await listed(ABOUT_SAM)
    const idle = filterToggle().getAttribute('aria-label')
    expect(screen.queryByRole('group', { name: 'Level' })).toBeNull()
    await user.click(filterToggle())
    await user.click(await option('Level', 'contradiction'))
    await listed([runs.id])
    expect(filterToggle().getAttribute('aria-label')).toBe(idle)
    await user.click(filterToggle())
    expect(filterToggle().getAttribute('aria-label')).not.toBe(idle)
    expect(rows()).toStrictEqual([runs.id])
  })

  it('lists the conclusions the peer made, and finds them by text', async () => {
    const user = userEvent.setup()
    open()
    await listed(ABOUT_SAM)
    await user.click(filterToggle())
    await user.click(await option('Direction', 'Made by sam'))
    await listed([trams.id])
    expect(rowButtons()[0]?.textContent).toContain('sam → hermes')
    await user.click(await option('Direction', 'About sam'))
    await user.type(screen.getByLabelText('Search conclusions'), 'SOURDOUGH')
    await listed([bread.id])
    expect(window.location.hash).toContain('conclusions.q=SOURDOUGH')
  })

  it("narrows by one of the peer's sessions and by date range", async () => {
    const user = userEvent.setup()
    open()
    await listed(ABOUT_SAM)
    await user.click(filterToggle())
    await user.click(await option('Session', 'Lisbon trip'))
    await listed([lisbon.id])
    expect(window.location.hash).toContain('conclusions.session=lisbon')
    await user.click(await option('Session', 'All sessions'))
    await user.type(screen.getByLabelText('From'), '2026-10-01')
    await listed([runs.id, lisbon.id])
    await user.type(screen.getByLabelText('To'), '2026-10-31')
    await listed([lisbon.id])
  })

  it('keeps the old rows while a filter loads, then returns to the full list from the cache', async () => {
    const user = userEvent.setup()
    const backend = open()
    await listed(ABOUT_SAM)
    await user.click(filterToggle())
    const { promise: held, resolve } = Promise.withResolvers<void>()
    backend.delays.set('/conclusions?workspace=w1&peer=sam&level=explicit', held)
    await user.click(await option('Level', 'explicit'))
    expect(list().getAttribute('aria-busy')).toBe('true')
    expect(rows()).toStrictEqual(ABOUT_SAM)
    resolve()
    await listed([lisbon.id])
    const asked = conclusionRequests(backend).length
    await user.click(await option('Level', 'All levels'))
    expect(rows()).toStrictEqual(ABOUT_SAM)
    expect(conclusionRequests(backend)).toHaveLength(asked)
  })

  it('puts the filters and the selected conclusion in the URL, apart from the Sessions view', async () => {
    const user = userEvent.setup()
    const backend = open('#/memory?tab=conclusions&q=trip&conclusions.level=explicit')
    await listed([lisbon.id])
    await user.click(rowButtons()[0] ?? list())
    expect(window.location.hash).toContain(`conclusion=${lisbon.id}`)
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Conclusion' }).textContent).toContain(
        lisbon.content,
      )
    })
    cleanup()
    window.history.replaceState(null, '', '/#/')
    render(<MemoryPage rest={backend.rest} />)
    await listed([lisbon.id])
    expect(within(list()).getByRole('button', { current: true }).dataset['conclusion']).toBe(
      lisbon.id,
    )
    expect(screen.getByLabelText<HTMLInputElement>('Search conclusions').value).toBe('')
  })

  it('reopens without a request, and refetches on Refresh, keeping its rows', async () => {
    const user = userEvent.setup()
    const backend = open()
    await listed(ABOUT_SAM)
    await user.click(screen.getByRole('tab', { name: 'Dreams' }))
    const asked = backend.requests.length
    await user.click(screen.getByRole('tab', { name: 'Conclusions' }))
    expect(rows()).toStrictEqual(ABOUT_SAM)
    expect(backend.requests).toHaveLength(asked)
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(rows()).toStrictEqual(ABOUT_SAM)
    await waitFor(() => {
      expect(conclusionRequests(backend)).toHaveLength(2)
    })
  })

  it('searches afresh after Refresh', async () => {
    const user = userEvent.setup()
    const backend = open()
    await user.type(screen.getByLabelText('Search conclusions'), 'lisbon')
    await listed([lisbon.id])
    const before = conclusionRequests(backend).find((path) => path.includes('q=lisbon'))
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    await waitFor(() => {
      expect(conclusionRequests(backend).filter((path) => path.includes('q=lisbon'))).toHaveLength(
        2,
      )
    })
    expect(conclusionRequests(backend).at(-1)).not.toBe(before)
  })

  it('says when no conclusion matches, and when the peer has none', async () => {
    const user = userEvent.setup()
    open()
    await user.type(screen.getByLabelText('Search conclusions'), 'nothing')
    expect(await screen.findByText('No conclusions match these filters')).toBeInstanceOf(
      HTMLElement,
    )
    cleanup()
    open('#/memory?tab=conclusions&peer=nobody')
    expect(await screen.findByText('No conclusions yet')).toBeInstanceOf(HTMLElement)
  })

  it("reports the backend's message when the conclusions fail", async () => {
    const backend = fakeBackend([shared])
    backend.failures.set('/conclusions', '502: {"detail": "Honcho is unreachable."}')
    window.history.replaceState(null, '', '/#/memory?tab=conclusions')
    render(<MemoryPage rest={backend.rest} />)
    expect((await screen.findByRole('alert')).textContent).toBe('Honcho is unreachable.')
  })
})
