// @vitest-environment happy-dom
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { MemoryPage } from '../src/memory-page.tsx'
import { fakeBackend } from './support/fake-backend.ts'
import type { FakeBackend, FakeConclusion, FakeWorkspace } from './support/fake-backend.ts'

const walks: FakeConclusion = {
  id: 'c-walks',
  content: 'Sam walks up\nto Alfama.',
  level: 'explicit',
  observer: 'hermes',
  observed: 'sam',
  sessionId: 'lisbon',
  cites: ['m1', 'm2'],
  createdAt: '2026-10-03T19:14:00Z',
}
const climbs: FakeConclusion = {
  id: 'c-climbs',
  content: 'Sam climbs the hills.',
  level: 'explicit',
  observer: 'hermes',
  observed: 'sam',
  sessionId: 'lisbon',
  cites: ['m2'],
  createdAt: '2026-10-03T19:15:00Z',
}
const hills: FakeConclusion = {
  id: 'c-hills',
  content: 'Sam likes hills.',
  level: 'deductive',
  observer: 'hermes',
  observed: 'sam',
  premises: [walks.id, climbs.id],
  timesDerived: 3,
  createdAt: '2026-12-05T01:50:40Z',
}

const shared: FakeWorkspace = {
  key: 'w1',
  label: 'default',
  defaultPeer: 'sam',
  peers: ['sam'],
  sessions: {
    sam: [
      {
        id: 'lisbon',
        createdAt: '2026-10-03T19:12:00Z',
        title: 'Lisbon trip',
        messages: [
          { id: 'm1', peer: 'sam', content: 'I walked\nup.', createdAt: '2026-10-03T19:12:00Z' },
          {
            id: 'm2',
            peer: 'hermes',
            content: 'Alfama is steep.',
            createdAt: '2026-10-03T19:13:00Z',
          },
        ],
      },
    ],
  },
  conclusions: [hills, climbs, walks],
}

const detail = (): HTMLElement => screen.getByRole('region', { name: 'Conclusion' })
const section = (name: string): HTMLElement => within(detail()).getByRole('region', { name })
const premises = (): string[] =>
  within(section('Premises'))
    .getAllByRole('listitem')
    .map((item) => item.textContent)
const senders = (): string[] =>
  within(section('Source messages'))
    .getAllByRole('article')
    .map((message) => message.querySelector('header')?.textContent ?? '')
const conclusionRequests = (backend: FakeBackend): string[] =>
  backend.requests.filter((path) => path.startsWith('/conclusion?'))
const selected = (): string | null =>
  new URLSearchParams(window.location.hash.split('?')[1]).get('conclusions.conclusion')

function open(conclusion: FakeConclusion, workspace = shared): FakeBackend {
  window.history.replaceState(
    null,
    '',
    `/#/memory?tab=conclusions&conclusions.conclusion=${conclusion.id}`,
  )
  const backend = fakeBackend([workspace])
  render(<MemoryPage rest={backend.rest} />)
  return backend
}

const title = (): string | null => within(detail()).getByRole('heading', { level: 2 }).textContent
const shown = (content: string): Promise<void> =>
  waitFor(() => {
    expect(title()).toBe(content)
  })

beforeEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('a conclusion’s detail', () => {
  it('shows the conclusion, its premises and the messages they cite', async () => {
    open(hills)
    await shown(hills.content)
    const text = detail().textContent
    expect(text).toContain('deductive')
    expect(text).toContain('hermes → sam')
    expect(text).toContain('2026')
    expect(text).toContain('Derived 3 times')
    expect(premises()).toStrictEqual([
      expect.stringContaining(walks.content),
      expect.stringContaining(climbs.content),
    ])
    expect(premises()[0]).toContain('explicit')
    expect(senders()).toStrictEqual([
      expect.stringContaining('sam'),
      expect.stringContaining('hermes'),
    ])
    expect(within(section('Source messages')).getByText(/I walked/u).textContent).toBe(
      'I walked\nup.',
    )
  })

  it('opens a premise, and Back returns to the conclusion', async () => {
    const user = userEvent.setup()
    open(hills)
    await shown(hills.content)
    await user.click(within(section('Premises')).getByRole('button', { name: /Sam walks/u }))
    await shown(walks.content)
    expect(selected()).toBe(walks.id)
    window.history.back()
    await shown(hills.content)
    expect(selected()).toBe(hills.id)
  })

  it('opens a source message in its session, highlighted', async () => {
    const user = userEvent.setup()
    open(hills)
    await shown(hills.content)
    const [, steep] = within(section('Source messages')).getAllByRole('article')
    await user.click(within(steep ?? detail()).getByRole('button', { name: 'Open in session' }))
    const session = await screen.findByRole('region', { name: 'Session' })
    await waitFor(() => {
      expect(within(session).getByRole('article', { current: true }).dataset['message']).toBe('m2')
    })
  })

  it('shows a missing premise or message as unavailable', async () => {
    const lost = { ...hills, premises: [walks.id, 'c-gone'] }
    const stray = { ...walks, cites: ['m1', 'm-gone'] }
    open(lost, { ...shared, conclusions: [lost, climbs, stray] })
    await shown(hills.content)
    expect(premises()).toStrictEqual([
      expect.stringContaining(walks.content),
      expect.stringContaining('Unavailable'),
    ])
    const [, gone] = within(section('Source messages')).getAllByRole('article')
    expect(gone?.textContent).toContain('Unavailable')
    expect(within(gone ?? detail()).queryByRole('button', { name: 'Open in session' })).toBeNull()
  })

  it('keeps the old detail while another loads, and reopens a visited one from the cache', async () => {
    const user = userEvent.setup()
    const backend = open(hills)
    await shown(hills.content)
    const { promise: held, resolve } = Promise.withResolvers<void>()
    backend.delays.set(`/conclusion?workspace=w1&id=${walks.id}`, held)
    await user.click(within(section('Premises')).getByRole('button', { name: /Sam walks/u }))
    expect(title()).toBe(hills.content)
    resolve()
    await shown(walks.content)
    const asked = conclusionRequests(backend).length
    window.history.back()
    await shown(hills.content)
    expect(conclusionRequests(backend)).toHaveLength(asked)
  })

  it("reports the backend's message when the conclusion fails", async () => {
    const backend = fakeBackend([shared])
    backend.failures.set('/conclusion?', 'Honcho has no such conclusion.')
    window.history.replaceState(
      null,
      '',
      `/#/memory?tab=conclusions&conclusions.conclusion=${hills.id}`,
    )
    render(<MemoryPage rest={backend.rest} />)
    expect((await within(detail()).findByRole('alert')).textContent).toBe(
      'Honcho has no such conclusion.',
    )
  })
})
