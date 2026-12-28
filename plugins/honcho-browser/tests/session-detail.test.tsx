// @vitest-environment happy-dom
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

import { DATE_TIME } from '../src/dates.ts'
import { MemoryPage } from '../src/memory-page.tsx'
import { fakeBackend } from './support/fake-backend.ts'
import type {
  FakeBackend,
  FakeMessage,
  FakeSession,
  FakeWorkspace,
} from './support/fake-backend.ts'

const lisbon: FakeSession = {
  id: '20261003_191204_8c2f1a',
  createdAt: '2026-10-03T19:12:00Z',
  summaries: {
    short: 'Sam plans\na trip.',
    long: 'Sam plans a **week** in Lisbon.\nHermes helps.',
  },
  title: 'Lisbon trip',
  members: ['sam', 'hermes'],
  messages: [
    {
      id: 'm1',
      peer: 'sam',
      content: 'Where should\nI stay?',
      createdAt: '2026-10-03T19:12:00Z',
    },
    { id: 'm2', peer: 'hermes', content: 'Try *Alfama*.', createdAt: '2026-10-03T19:14:00Z' },
  ],
}
const garden: FakeSession = {
  id: '20260815_174500_44d9c0',
  createdAt: '2026-08-15T17:45:00Z',
  members: ['sam'],
  messages: [
    { id: 'g1', peer: 'sam', content: 'Plant tomatoes.', createdAt: '2026-08-15T17:45:00Z' },
  ],
}

const chat = (count: number): FakeMessage[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `message-${String(index)}`,
    peer: index % 2 === 0 ? 'sam' : 'hermes',
    content: `Line ${String(index)}`,
    createdAt: '2026-08-15T17:45:00Z',
  }))

const workspace = (sessions: readonly FakeSession[], pageSize?: number): FakeWorkspace => ({
  key: 'w1',
  label: 'default',
  defaultPeer: 'sam',
  peers: ['sam', 'hermes'],
  sessions: { sam: sessions },
  ...(pageSize === undefined ? {} : { pageSize }),
})

const dateOf = ({ createdAt }: FakeSession): string => DATE_TIME.format(new Date(createdAt))
const detail = (): HTMLElement => screen.getByRole('region', { name: 'Session' })
const messageIds = (): string[] =>
  within(detail())
    .queryAllByRole('article')
    .map((message) => message.dataset['message'] ?? '')
const sessionRequests = (backend: FakeBackend): string[] =>
  backend.requests.filter((path) => path.startsWith('/session?'))

function open(
  hash: string,
  sessions: readonly FakeSession[] = [lisbon, garden],
  pageSize?: number,
): FakeBackend {
  window.history.replaceState(null, '', `/${hash}`)
  const backend = fakeBackend([workspace(sessions, pageSize)])
  render(<MemoryPage rest={backend.rest} />)
  return backend
}

const pick = async (session: FakeSession): Promise<void> => {
  const user = userEvent.setup()
  const list = screen.getByRole('list', { name: 'Sessions' })
  const row = await waitFor(() => {
    const found = within(list)
      .getAllByRole('button')
      .find((button) => button.dataset['session'] === session.id)
    if (found === undefined) throw new Error(`No row for ${session.id}`)
    return found
  })
  await user.click(row)
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('the session detail', () => {
  it("shows a picked session's summaries, members and messages as plain text with line breaks", async () => {
    open('')
    await pick(lisbon)
    await waitFor(() => {
      expect(messageIds()).toStrictEqual(['m1', 'm2'])
    })
    const shown = detail()
    expect(within(shown).getByRole('region', { name: 'Short summary' }).textContent).toContain(
      'Sam plans\na trip.',
    )
    expect(within(shown).getByRole('region', { name: 'Long summary' }).textContent).toContain(
      'Sam plans a **week** in Lisbon.\nHermes helps.',
    )
    const members = within(within(shown).getByRole('list', { name: 'Members' })).getAllByRole(
      'listitem',
    )
    expect(members.map((member) => member.textContent)).toStrictEqual(['sam', 'hermes'])
    const [first, second] = within(shown).getAllByRole('article')
    expect(first?.textContent).toContain('sam')
    expect(first?.textContent).toContain('Where should\nI stay?')
    expect(second?.textContent).toContain('Try *Alfama*.')
    expect(within(shown).queryByRole('strong')).toBeNull()
  })

  it("heads a titled session's detail with its title, its start beneath as metadata", async () => {
    open('')
    await pick(lisbon)
    const heading = await within(detail()).findByRole('heading', { level: 2 })
    expect(heading.textContent).toBe('Lisbon trip')
    expect(heading.parentElement?.textContent).toContain(dateOf(lisbon))
  })

  it('heads an untitled session with its start, as its row does', async () => {
    open('')
    await pick(garden)
    const heading = await within(detail()).findByRole('heading', { level: 2 })
    expect(heading.textContent).toBe(dateOf(garden))
  })

  it('says when a session has no summary yet', async () => {
    open('')
    await pick(garden)
    await waitFor(() => {
      expect(messageIds()).toStrictEqual(['g1'])
    })
    expect(within(detail()).getByText('No summary yet')).toBeInstanceOf(HTMLElement)
  })

  it('appends the next page of messages with "Load more"', async () => {
    const user = userEvent.setup()
    const long = { ...garden, messages: chat(3) }
    open(`#/memory?session=${long.id}`, [long], 2)
    await waitFor(() => {
      expect(messageIds()).toHaveLength(2)
    })
    await user.click(within(detail()).getByRole('button', { name: 'Load more' }))
    await waitFor(() => {
      expect(messageIds()).toStrictEqual(chat(3).map(({ id }) => id))
    })
    expect(within(detail()).queryByRole('button', { name: 'Load more' })).toBeNull()
  })

  it('opens a linked message highlighted and in view, loading pages until it is found', async () => {
    const scrolled: string[] = []
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function seen(
      this: HTMLElement,
    ) {
      scrolled.push(this.dataset['message'] ?? '')
    })
    onTestFinished(() => {
      scroll.mockRestore()
    })
    const long = { ...garden, messages: chat(5) }
    const wanted = 'message-4'
    open(`#/memory?session=${long.id}&message=${wanted}`, [long], 2)
    await waitFor(() => {
      expect(within(detail()).getByRole('article', { current: true }).dataset['message']).toBe(
        wanted,
      )
    })
    expect(messageIds()).toHaveLength(5)
    expect(scrolled).toStrictEqual([wanted])
  })

  it('keeps the old detail while another session loads, and reopens a visited one from the cache', async () => {
    const backend = open('')
    await pick(lisbon)
    await waitFor(() => {
      expect(messageIds()).toStrictEqual(['m1', 'm2'])
    })
    const { promise: held, resolve } = Promise.withResolvers<void>()
    backend.delays.set(`/session?workspace=w1&id=${garden.id}`, held)
    await pick(garden)
    expect(messageIds()).toStrictEqual(['m1', 'm2'])
    resolve()
    await waitFor(() => {
      expect(messageIds()).toStrictEqual(['g1'])
    })
    const asked = sessionRequests(backend).length
    await pick(lisbon)
    expect(messageIds()).toStrictEqual(['m1', 'm2'])
    expect(sessionRequests(backend)).toHaveLength(asked)
  })

  it("reports the backend's message when the session fails", async () => {
    const backend = fakeBackend([workspace([lisbon])])
    backend.failures.set('/session?', 'Honcho has no such session.')
    window.history.replaceState(null, '', `/#/memory?session=${lisbon.id}`)
    render(<MemoryPage rest={backend.rest} />)
    expect((await within(detail()).findByRole('alert')).textContent).toBe(
      'Honcho has no such session.',
    )
  })
})
