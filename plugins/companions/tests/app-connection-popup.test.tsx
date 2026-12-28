// @vitest-environment happy-dom
import type { Payload } from '@hermes-plugins/ui/testing/gateway'
import { act, screen, waitFor, within } from '@testing-library/react'
import type { RenderResult } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'

import type { CurrentSessions } from '../src/current-sessions.ts'
import { appConnectionGateway } from './support/fake-app-connections.ts'
import type { AppConnectionGateway } from './support/fake-app-connections.ts'
import { fakeSessions } from './support/fake-sessions.ts'
import { renderPage } from './support/render-page.tsx'

beforeEach(() => {
  localStorage.clear()
})

const notes: Payload = { name: 'notes' }
const locked: Payload = {
  name: 'notes',
  required_env: [{ name: 'KEY', required: true, secret: true, default: '', prompt: 'Its key' }],
}
const gmail: Payload = { name: 'gmail', kind: 'connector', action: 'connect' }
const link = 'https://sign.in/?state=1'

interface Asked {
  readonly gateway: AppConnectionGateway
  readonly sessions: CurrentSessions
  readonly page: RenderResult
}

const popup = (): HTMLElement | null => screen.queryByRole('dialog')
const row = (name: string): HTMLElement => within(popup()!).getByRole('listitem', { name })
const press = async (name: string, inside = popup()!): Promise<void> => {
  await userEvent.click(within(inside).getByRole('button', { name }))
}
const message = (): HTMLElement => screen.getByRole('textbox', { name: 'Message' })
const state = (): string | undefined =>
  document.querySelector<HTMLElement>('.companions')?.dataset['state']
const waits = (): boolean =>
  screen
    .queryAllByRole('status')
    .some(({ textContent }) => textContent === 'The agent is waiting for your answer')

async function asked(request: Payload): Promise<Asked> {
  const gateway = appConnectionGateway()
  const sessions = fakeSessions()
  const page = renderPage({ gateway, sessions })
  await userEvent.type(await screen.findByRole('textbox', { name: 'Message' }), 'hello{Enter}')
  act(() => {
    gateway.askToConnect('op', request)
  })
  return { gateway, sessions, page }
}

it('allows an app, follows it until it is connected, and goes, the turn running on', async () => {
  const { gateway } = await asked({ targets: [notes] })
  expect([state(), waits()]).toStrictEqual(['thinking', true])
  await press('Allow')
  expect(gateway.replies()).toStrictEqual([
    { targets: [{ name: 'notes', status: 'approved', env: {} }] },
  ])
  act(() => {
    gateway.move('notes', { state: 'initiated' })
  })
  expect(within(row('Notes')).queryByRole('button', { name: 'Allow' })).toBeNull()
  act(() => {
    gateway.move('notes', { state: 'connected' })
  })
  expect(row('Notes').textContent).toContain('Connected')
  act(() => {
    gateway.settle()
  })
  expect(popup()).toBeNull()
  expect([state(), waits()]).toStrictEqual(['thinking', false])
})

it('takes the key an app needs, hidden, before it can be allowed', async () => {
  const { gateway } = await asked({ targets: [locked] })
  const field = within(popup()!).getByLabelText('Its key')
  expect(field).toHaveProperty('type', 'password')
  await userEvent.type(field, '  {Enter}')
  expect(gateway.replies()).toStrictEqual([])
  await userEvent.clear(field)
  await userEvent.type(field, 'hush{Enter}')
  expect(gateway.replies()).toStrictEqual([
    { targets: [{ name: 'notes', status: 'approved', env: { KEY: 'hush' } }] },
  ])
  expect(document.body.textContent).not.toContain('hush')
  expect(Object.values(localStorage).join('')).not.toContain('hush')
})

it('offers the sign-in page of an app once Hermes has it, and starts one over that failed', async () => {
  const { gateway } = await asked({ targets: [gmail] })
  expect(within(popup()!).queryByRole('link')).toBeNull()
  act(() => {
    gateway.move('gmail', { state: 'initiated', connect_url: link })
  })
  const signIn = within(row('Gmail')).getByRole('link', { name: 'Sign in' })
  expect(signIn).toHaveProperty('href', link)
  expect(signIn).toHaveProperty('target', '_blank')
  act(() => {
    gateway.move('gmail', { state: 'failed', detail: 'access denied' })
  })
  expect(row('Gmail').textContent).toContain('access denied')
  await press('Try again')
  expect(gateway.replies()).toStrictEqual([{ again: ['gmail'] }])
})

it('skips one app of several, and then the rest', async () => {
  const { gateway } = await asked({ targets: [notes, gmail, { name: 'diary' }] })
  await press('Skip', row('Notes'))
  expect(row('Notes').textContent).toContain('Skipped')
  expect(row('Diary').textContent).not.toContain('Skipped')
  await press('Skip the rest')
  // Hermes is still fetching the hosted one's page, and goes on with it
  expect(gateway.replies().at(-1)).toStrictEqual({
    targets: [{ name: 'diary', status: 'skipped' }],
  })
  await press('Skip the rest')
  expect(gateway.replies().at(-1)).toStrictEqual({ settled_by: 'continue' })
  expect(popup()).toBeNull()
})

it('drops news that is older than what it shows, or of another request', async () => {
  const { gateway } = await asked({ targets: [notes] })
  act(() => {
    gateway.move('notes', { state: 'initiated' })
    gateway.move('notes', { state: 'failed', detail: 'no answer' })
    gateway.repeat(1)
    gateway.emit('connection.update', { op_id: 'other', seq: 9, settled: true, targets: [notes] })
  })
  expect(row('Notes').textContent).toContain('no answer')
})

it.each([{ targets: [notes] }, { targets: [], display: { suggested: ['gmail'] } }])(
  'leaves at once when Hermes stops waiting: %j',
  async (request) => {
    const { gateway } = await asked(request)
    expect(popup()).not.toBeNull()
    act(() => {
      gateway.settle()
    })
    expect(popup()).toBeNull()
  },
)

it('goes when a message interrupts it, and when an answer finds that Hermes waits no more', async () => {
  const { gateway } = await asked({ targets: [notes] })
  await userEvent.type(message(), 'never mind{Enter}')
  expect(popup()).toBeNull()
  act(() => {
    gateway.askToConnect('next', { targets: [notes] })
    gateway.settle(false)
  })
  await press('Allow')
  expect(popup()).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('stays with what was typed, and says why, when the answer did not reach Hermes', async () => {
  const { gateway } = await asked({ targets: [locked] })
  gateway.failNext('connection.respond', 'The gateway is not connected.')
  await userEvent.type(within(popup()!).getByLabelText('Its key'), 'hush{Enter}')
  expect(screen.getByRole('alert').textContent).toBe('The gateway is not connected.')
  await press('Allow')
  expect(gateway.replies()).toHaveLength(1)
})

it('stays when a message that would have interrupted the turn was not taken', async () => {
  const { gateway } = await asked({ targets: [notes] })
  gateway.failNext('prompt.submit', 'The gateway is not connected.')
  await userEvent.type(message(), 'never mind{Enter}')
  expect(popup()).not.toBeNull()
})

it('shows an open request, as far as it has got, when the page reopens', async () => {
  const { gateway, sessions, page } = await asked({ targets: [notes, gmail] })
  act(() => {
    gateway.move('gmail', { state: 'initiated', connect_url: link })
  })
  page.unmount()
  renderPage({ gateway, sessions })
  await waitFor(() => {
    expect(within(row('Gmail')).getByRole('link')).toHaveProperty('href', link)
  })
  expect([state(), waits()]).toStrictEqual(['thinking', true])
})

it('answers which apps the user wants with a suggestion, or their own words', async () => {
  const display = { suggested: ['google-drive'] }
  const { gateway } = await asked({ targets: [], display })
  await press('Google Drive')
  expect(popup()).toBeNull()
  act(() => {
    gateway.askToConnect('next', { targets: [], display })
  })
  await userEvent.type(within(popup()!).getByRole('textbox'), 'my calendar{Enter}')
  expect(popup()).toBeNull()
  expect(gateway.replies()).toStrictEqual([
    { said: 'Connect Google Drive', settled_by: 'continue' },
    { said: 'my calendar', settled_by: 'continue' },
  ])
})

it('keeps the focus on the card as its buttons come and go', async () => {
  const { gateway } = await asked({ targets: [notes, gmail] })
  expect(document.activeElement).toBe(popup())
  await press('Allow', row('Notes'))
  act(() => {
    gateway.move('notes', { state: 'initiated' })
  })
  expect(popup()?.contains(document.activeElement)).toBe(true)
})
