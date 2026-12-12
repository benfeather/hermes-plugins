// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { MemoryPage } from '../src/memory-page.tsx'
import { fakeBackend, PAGE_SIZE } from './support/fake-backend.ts'
import type { FakeBackend, FakeConclusion, FakeWorkspace } from './support/fake-backend.ts'
import type { FakeDream } from './support/fake-dreams.ts'

const cold: FakeConclusion = {
  id: 'c-cold',
  content: "Sam's bread fails in the cold kitchen.",
  level: 'deductive',
  observer: 'hermes',
  observed: 'sam',
  createdAt: '2026-12-01T03:22:00Z',
}
const kitchen: FakeConclusion = {
  id: 'c-kitchen',
  content: "Sam's flat is 17°C in the mornings.",
  level: 'explicit',
  observer: 'hermes',
  observed: 'sam',
  createdAt: '2026-11-20T09:00:00Z',
}
const bread: FakeDream = {
  id: 'd-bread',
  type: 'omni',
  observer: 'hermes',
  observed: 'sam',
  startedAt: '2026-12-01T03:20:00Z',
  created: [
    {
      conclusion: { id: cold.id, content: cold.content, level: 'deductive' },
      premises: [
        { id: kitchen.id, content: kitchen.content, level: 'explicit' },
        {
          id: 'c-starter',
          content: "Sam's starter is weak.",
          level: 'explicit',
          status: 'removed',
          removedInRun: 'd-card',
        },
        { id: 'c-gone' },
      ],
    },
  ],
  removed: [{ id: 'c-daily', content: 'Sam bakes daily.', replacedBy: cold.id }],
}
const card: FakeDream = {
  id: 'd-card',
  type: 'card_refresh',
  observer: 'hermes',
  observed: 'sam',
  startedAt: '2026-11-20T04:05:00Z',
}
const runs: FakeDream = {
  id: 'd-runs',
  type: 'omni',
  observer: 'coder',
  observed: 'sam',
  startedAt: '2026-10-30T03:10:00Z',
  created: [{ conclusion: { id: 'c-runs', content: 'Sam runs mornings.' }, premises: [] }],
}
// One that changed sam's own view of Hermes
const trams: FakeDream = {
  id: 'd-trams',
  type: 'omni',
  observer: 'sam',
  observed: 'hermes',
  startedAt: '2026-11-10T02:40:00Z',
}

const shared: FakeWorkspace = {
  key: 'w1',
  label: 'default, coder',
  defaultPeer: 'sam',
  peers: ['sam', 'hermes'],
  conclusions: [cold, kitchen],
  dreams: [bread, card, trams, runs],
}
const ABOUT_SAM = [bread.id, card.id, runs.id]

const list = (): HTMLElement => screen.getByRole('list', { name: 'Dream runs' })
const rowButtons = (): HTMLElement[] =>
  within(list())
    .queryAllByRole('button')
    .filter((row) => row.textContent !== 'Load more')
const rows = (): string[] => rowButtons().map((row) => row.dataset['dream'] ?? '')
const listed = (ids: readonly string[]): Promise<void> =>
  waitFor(() => {
    expect(rows()).toStrictEqual(ids)
  })
const detail = (): HTMLElement => screen.getByRole('region', { name: 'Dream run' })
const filterToggle = (): HTMLElement => screen.getByRole('button', { name: /^Filters/u })
const dreamRequests = (backend: FakeBackend): string[] =>
  backend.requests.filter((path) => path.startsWith('/dreams'))
const option = (group: string, name: string): Promise<HTMLElement> =>
  within(screen.getByRole('group', { name: group })).findByRole('option', { name })

function open(hash = '#/memory?tab=dreams', workspaces = [shared]): FakeBackend {
  window.history.replaceState(null, '', `/${hash}`)
  const backend = fakeBackend(workspaces)
  render(<MemoryPage rest={backend.rest} />)
  return backend
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('the Dreams sidebar', () => {
  it('shows placeholder rows, then the runs about the peer, newest first', async () => {
    open()
    expect(list().getAttribute('aria-busy')).toBe('true')
    await listed(ABOUT_SAM)
    expect(list().getAttribute('aria-busy')).toBe('false')
  })

  it('shows each run with its type, its direction, its start and what it created and removed', async () => {
    open()
    await listed(ABOUT_SAM)
    const text = rowButtons()[0]?.textContent ?? ''
    expect(text).toContain('omni')
    expect(text).toContain('hermes → sam')
    expect(text).toContain('2026')
    expect(text).toContain('1 created')
    expect(text).toContain('1 removed')
  })

  it('appends the next page with "Load more"', async () => {
    const user = userEvent.setup()
    const many = Array.from({ length: PAGE_SIZE + 2 }, (_, index) => ({
      ...card,
      id: `d-${String(index)}`,
    }))
    open(undefined, [{ ...shared, dreams: many }])
    await listed(many.slice(0, PAGE_SIZE).map(({ id }) => id))
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    await listed(many.map(({ id }) => id))
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
  })

  it('narrows by type, and shows the filter dot once the panel closes', async () => {
    const user = userEvent.setup()
    open()
    await listed(ABOUT_SAM)
    const idle = filterToggle().getAttribute('aria-label')
    await user.click(filterToggle())
    await user.click(await option('Type', 'card refresh'))
    await listed([card.id])
    expect(window.location.hash).toContain('dreams.type=card_refresh')
    await user.click(filterToggle())
    expect(filterToggle().getAttribute('aria-label')).not.toBe(idle)
  })

  it("lists the runs that changed the peer's own view, by date range and by text", async () => {
    const user = userEvent.setup()
    open()
    await listed(ABOUT_SAM)
    await user.click(filterToggle())
    await user.click(await option('Direction', 'By sam'))
    await listed([trams.id])
    await user.click(await option('Direction', 'About sam'))
    await user.type(screen.getByLabelText('From'), '2026-11-01')
    await listed([bread.id, card.id])
    await user.type(screen.getByLabelText('Search dream runs'), 'DAILY')
    await listed([bread.id])
    expect(window.location.hash).toContain('dreams.q=DAILY')
  })

  it('keeps the old rows while a filter loads, then returns to the full list from the cache', async () => {
    const user = userEvent.setup()
    const backend = open()
    await listed(ABOUT_SAM)
    await user.click(filterToggle())
    const { promise: held, resolve } = Promise.withResolvers<void>()
    backend.delays.set('/dreams?workspace=w1&peer=sam&direction=made', held)
    await user.click(await option('Direction', 'By sam'))
    expect(list().getAttribute('aria-busy')).toBe('true')
    expect(rows()).toStrictEqual(ABOUT_SAM)
    resolve()
    await listed([trams.id])
    const asked = dreamRequests(backend).length
    await user.click(await option('Direction', 'About sam'))
    expect(rows()).toStrictEqual(ABOUT_SAM)
    expect(dreamRequests(backend)).toHaveLength(asked)
  })

  it('reopens without a request, and refetches on Refresh, keeping its rows', async () => {
    const user = userEvent.setup()
    const backend = open()
    await listed(ABOUT_SAM)
    await user.click(screen.getByRole('tab', { name: 'Conclusions' }))
    const asked = dreamRequests(backend).length
    await user.click(screen.getByRole('tab', { name: 'Dreams' }))
    expect(rows()).toStrictEqual(ABOUT_SAM)
    expect(dreamRequests(backend)).toHaveLength(asked)
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(rows()).toStrictEqual(ABOUT_SAM)
    await waitFor(() => {
      expect(dreamRequests(backend)).toHaveLength(asked + 1)
    })
  })

  it('says when no run matches, and when the peer has none', async () => {
    const user = userEvent.setup()
    open()
    await user.type(screen.getByLabelText('Search dream runs'), 'nothing')
    expect(await screen.findByText('No dream runs match these filters')).toBeInstanceOf(HTMLElement)
    cleanup()
    open('#/memory?tab=dreams&peer=nobody')
    expect(await screen.findByText('No dream runs yet')).toBeInstanceOf(HTMLElement)
  })

  it("reports the backend's message when the runs fail", async () => {
    const backend = fakeBackend([shared])
    backend.failures.set('/dreams', '502: {"detail": "Honcho is unreachable."}')
    window.history.replaceState(null, '', '/#/memory?tab=dreams')
    render(<MemoryPage rest={backend.rest} />)
    expect((await screen.findByRole('alert')).textContent).toBe('Honcho is unreachable.')
  })
})

describe("a dream run's detail", () => {
  const section = (name: string): HTMLElement => within(detail()).getByRole('region', { name })

  it('prompts for a run until one is picked, and keeps the pick in the URL', async () => {
    const user = userEvent.setup()
    open()
    expect(detail().textContent).toContain('No dream run selected')
    await listed(ABOUT_SAM)
    await user.click(rowButtons()[0] ?? list())
    expect(window.location.hash).toContain(`dreams.dream=${bread.id}`)
    expect(within(list()).getByRole('button', { current: true }).dataset['dream']).toBe(bread.id)
  })

  it('shows what the run created with their premises, and what it removed, each with its status', async () => {
    open(`#/memory?tab=dreams&dreams.dream=${bread.id}`)
    await waitFor(() => {
      expect(section('Created').textContent).toContain(cold.content)
    })
    const created = section('Created').textContent
    expect(created).toContain(kitchen.content)
    expect(created).toContain('current')
    expect(created).toContain("Sam's starter is weak.")
    expect(created).toContain('removed')
    expect(created).toContain('unavailable')
    expect(section('Removed').textContent).toContain('Sam bakes daily.')
  })

  it('opens a created conclusion on the Conclusions tab, and Back returns to the run', async () => {
    const user = userEvent.setup()
    open(`#/memory?tab=dreams&dreams.dream=${bread.id}`)
    const link = await within(detail()).findByRole('button', {
      name: new RegExp(cold.content, 'u'),
    })
    await user.click(link)
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Conclusions')
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Conclusion' }).textContent).toContain(cold.content)
    })
    window.history.back()
    await waitFor(() => {
      expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Dreams')
    })
    expect(window.location.hash).toContain(`dreams.dream=${bread.id}`)
  })

  it('opens the run that removed a premise', async () => {
    const user = userEvent.setup()
    open(`#/memory?tab=dreams&dreams.dream=${bread.id}`)
    await user.click(
      await within(detail()).findByRole('button', { name: 'Removed in a later run' }),
    )
    expect(window.location.hash).toContain(`dreams.dream=${card.id}`)
    await waitFor(() => {
      expect(detail().textContent).toContain('card refresh')
    })
  })

  it("reports the backend's message for a run Honcho does not have", async () => {
    open('#/memory?tab=dreams&dreams.dream=nowhere')
    expect((await within(detail()).findByRole('alert')).textContent).toBe(
      'Honcho has no such dream run.',
    )
  })
})
