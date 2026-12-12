// @vitest-environment happy-dom
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { MemoryPage } from '../src/memory-page.tsx'
import { fakeBackend } from './support/fake-backend.ts'
import type { FakeBackend, FakeWorkspace } from './support/fake-backend.ts'

const representation = '## Explicit Observations\n\nSam runs early.'
const shared: FakeWorkspace = {
  key: 'w1',
  label: 'default',
  defaultPeer: 'sam',
  peers: ['sam', 'hermes'],
  profiles: { sam: { card: ['Name: Sam', 'Vegetarian'], representation } },
}

const panel = (): HTMLElement => screen.getByRole('tabpanel', { name: 'Profile' })
const section = (name: string): HTMLElement => within(panel()).getByRole('region', { name })
const facts = (): string[] =>
  within(section('Peer card'))
    .queryAllByRole('listitem')
    .map((item) => item.textContent)
const profileRequests = (backend: FakeBackend): string[] =>
  backend.requests.filter((path) => path.startsWith('/profile?'))
const shows = (text: string): Promise<void> =>
  waitFor(() => {
    expect(panel().textContent).toContain(text)
  })

function open(workspace = shared): FakeBackend {
  window.history.replaceState(null, '', '/#/memory?tab=profile')
  const backend = fakeBackend([workspace])
  render(<MemoryPage rest={backend.rest} />)
  return backend
}

async function pickPeer(peer: string): Promise<void> {
  const user = userEvent.setup()
  const picker = screen.getByRole('group', { name: 'Peer' })
  await waitFor(() => {
    expect(within(picker).queryAllByRole('option')).not.toHaveLength(0)
  })
  await user.click(within(picker).getByRole('option', { name: peer }))
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('the Profile page', () => {
  it("shows the peer's card as facts and its representation as text", async () => {
    open()
    await waitFor(() => {
      expect(facts()).toStrictEqual(['Name: Sam', 'Vegetarian'])
    })
    expect(within(section('Representation')).getByText(/Sam runs/u).textContent).toBe(
      representation,
    )
  })

  it('shows a peer with no card or representation yet as empty', async () => {
    open()
    await shows('Vegetarian')
    await pickPeer('hermes')
    await shows('No peer card yet')
    expect(panel().textContent).toContain('No representation yet')
    expect(facts()).toStrictEqual([])
  })

  it('reopens a visited profile from the cache until Refresh', async () => {
    const user = userEvent.setup()
    const backend = open()
    await shows('Vegetarian')
    await pickPeer('hermes')
    await shows('No peer card yet')
    await pickPeer('sam')
    await shows('Vegetarian')
    expect(profileRequests(backend)).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    await waitFor(() => {
      expect(profileRequests(backend)).toHaveLength(3)
    })
    expect(panel().textContent).toContain('Vegetarian')
  })

  it("keeps the last peer's profile while the next one loads", async () => {
    const backend = open()
    await shows('Vegetarian')
    const { promise: held, resolve } = Promise.withResolvers<void>()
    backend.delays.set('/profile?workspace=w1&peer=hermes', held)
    await pickPeer('hermes')
    expect(facts()).toStrictEqual(['Name: Sam', 'Vegetarian'])
    resolve()
    await shows('No peer card yet')
  })

  it("reports the backend's message when the profile fails", async () => {
    const backend = fakeBackend([shared])
    backend.failures.set('/profile?', 'Honcho is unreachable.')
    window.history.replaceState(null, '', '/#/memory?tab=profile')
    render(<MemoryPage rest={backend.rest} />)
    expect((await within(panel()).findByRole('alert')).textContent).toBe('Honcho is unreachable.')
  })
})
