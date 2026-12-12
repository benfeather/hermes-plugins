// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { MemoryPage } from '../src/memory-page.tsx'
import { fakeBackend } from './support/fake-backend.ts'
import type { FakeBackend, FakeWorkspace } from './support/fake-backend.ts'

const shared: FakeWorkspace = {
  key: 'w1',
  label: 'default',
  defaultPeer: 'sam',
  peers: ['sam', 'hermes'],
  sessions: {
    sam: [
      {
        id: 'bread',
        createdAt: '2026-09-12T08:40:00Z',
        title: 'Baking',
        scope: 'kitchen',
        messages: [
          {
            id: 'm1',
            peer: 'sam',
            content: 'My sourdough died.',
            createdAt: '2026-09-12T08:45:00Z',
          },
          {
            id: 'm2',
            peer: 'hermes',
            content: 'Feed the sourdough.',
            createdAt: '2026-09-12T08:46:00Z',
          },
          { id: 'm3', peer: 'sam', content: 'Sourdough lives!', createdAt: '2026-09-13T08:00:00Z' },
        ],
      },
      {
        id: 'lisbon',
        createdAt: '2026-10-03T19:12:00Z',
        messages: [
          {
            id: 'm4',
            peer: 'sam',
            content: 'Sourdough in Lisbon?',
            createdAt: '2026-10-03T19:13:00Z',
          },
        ],
      },
    ],
  },
}

const searchBox = (): HTMLElement => screen.getByRole('searchbox', { name: 'Search messages' })
const searches = (backend: FakeBackend): string[] =>
  backend.requests.filter((path) => path.startsWith('/search'))
const table = (): HTMLElement => screen.getByRole('table', { name: 'Search results' })
const resultRows = (): HTMLElement[] => within(table()).getAllByRole('row').slice(1)
const results = (): string[] => resultRows().map((row) => row.dataset['message'] ?? '')
const found = (ids: readonly string[]): Promise<void> =>
  waitFor(() => {
    expect(results()).toStrictEqual(ids)
  })
const option = (group: string, name: string): Promise<HTMLElement> =>
  within(screen.getByRole('group', { name: group })).findByRole('option', { name })

function open(hash = '#/memory?tab=search'): FakeBackend {
  window.history.replaceState(null, '', `/${hash}`)
  const backend = fakeBackend([shared])
  render(<MemoryPage rest={backend.rest} />)
  return backend
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
  window.localStorage.clear()
})

describe('the Search page', () => {
  it('asks for a query, and searches only when Enter is pressed', async () => {
    const user = userEvent.setup()
    const backend = open()
    expect(await screen.findByText('Type a query and press Enter')).toBeInstanceOf(HTMLElement)
    await user.type(searchBox(), 'sourdough')
    expect(searches(backend)).toStrictEqual([])
    await user.keyboard('{Enter}')
    await found(['m1', 'm3', 'm4'])
    expect(searches(backend)).toHaveLength(1)
  })

  it('shows each result with its time, peer, session title or ID, and text', async () => {
    const user = userEvent.setup()
    open()
    await user.type(searchBox(), 'sourdough{Enter}')
    await found(['m1', 'm3', 'm4'])
    const [baking, , lisbon] = resultRows()
    expect(baking?.textContent).toContain('sam')
    expect(baking?.textContent).toContain('Baking')
    expect(baking?.textContent).toContain('My sourdough died.')
    expect(baking?.textContent).toContain('2026')
    expect(lisbon?.textContent).toContain('lisbon')
  })

  it('says when a query finds nothing', async () => {
    const user = userEvent.setup()
    open()
    await user.type(searchBox(), 'croissant{Enter}')
    expect(await screen.findByText('No results for “croissant”')).toBeInstanceOf(HTMLElement)
  })

  it('shows why a search failed', async () => {
    const user = userEvent.setup()
    const backend = open()
    backend.failures.set('/search', '502: {"detail": "Honcho is unreachable."}')
    await user.type(searchBox(), 'sourdough{Enter}')
    expect((await screen.findByRole('alert')).textContent).toContain('Honcho is unreachable.')
  })

  it('marks the query in the results while Highlight is on', async () => {
    const user = userEvent.setup()
    open()
    await user.type(searchBox(), 'sourdough{Enter}')
    await found(['m1', 'm3', 'm4'])
    expect(table().querySelectorAll('mark')).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Highlight' }))
    const marked = [...table().querySelectorAll('mark')].map((mark) => mark.textContent)
    expect(marked).toStrictEqual(['sourdough', 'Sourdough', 'Sourdough'])
  })

  it('opens a result in its session, with the message highlighted', async () => {
    const user = userEvent.setup()
    open()
    await user.type(searchBox(), 'sourdough{Enter}')
    await found(['m1', 'm3', 'm4'])
    await user.click(resultRows()[1] ?? table())
    const session = await screen.findByRole('region', { name: 'Session' })
    await waitFor(() => {
      expect(within(session).getByRole('article', { current: true }).dataset['message']).toBe('m3')
    })
  })

  it('keeps the results on a filter change, and searches again only on Enter', async () => {
    const user = userEvent.setup()
    const backend = open()
    await user.type(searchBox(), 'sourdough{Enter}')
    await found(['m1', 'm3', 'm4'])
    await user.click(screen.getByRole('button', { name: /^Filters/u }))
    await user.click(await option('Session', 'Baking'))
    await user.click(await option('Results', '10'))
    expect(screen.getByText(/Filters changed: press Enter to search again/u)).toBeInstanceOf(
      HTMLElement,
    )
    expect(results()).toStrictEqual(['m1', 'm3', 'm4'])
    expect(searches(backend)).toHaveLength(1)
    await user.type(searchBox(), '{Enter}')
    await found(['m1', 'm3'])
    expect(searches(backend).at(-1)).toContain('limit=10')
    expect(searches(backend)).toHaveLength(2)
    expect(screen.queryByText(/Filters changed/u)).toBeNull()
  })

  it('treats a * in the URL as a session ID, never as All sessions', async () => {
    const user = userEvent.setup()
    const backend = open('#/memory?tab=search&search.session=*')
    await user.click(screen.getByRole('button', { name: /^Filters/u }))
    expect((await option('Session', 'All sessions')).getAttribute('aria-selected')).toBe('false')
    await user.type(searchBox(), 'sourdough{Enter}')
    await waitFor(() => {
      expect(searches(backend)).toHaveLength(1)
    })
    await user.click(await option('Session', 'All sessions'))
    await user.type(searchBox(), '{Enter}')
    await found(['m1', 'm3', 'm4'])
    expect(searches(backend).at(-1)).not.toContain('session=')
  })

  it('keeps the last results across a switch of tab, without searching again', async () => {
    const user = userEvent.setup()
    const backend = open()
    await user.type(searchBox(), 'sourdough{Enter}')
    await found(['m1', 'm3', 'm4'])
    await user.click(screen.getByRole('tab', { name: 'Sessions' }))
    await user.click(screen.getByRole('tab', { name: 'Search' }))
    await found(['m1', 'm3', 'm4'])
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    cleanup()
    render(<MemoryPage rest={backend.rest} />)
    await found(['m1', 'm3', 'm4'])
    expect(searches(backend)).toHaveLength(1)
  })
})
