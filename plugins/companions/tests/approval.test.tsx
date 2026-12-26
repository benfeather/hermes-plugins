// @vitest-environment happy-dom
import { fakeGateway } from '@hermes-plugins/ui/testing/gateway'
import type { FakeGateway, Payload } from '@hermes-plugins/ui/testing/gateway'
import { act, screen, waitFor, within } from '@testing-library/react'
import type { RenderResult } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'

import type { CurrentSessions } from '../src/current-sessions.ts'
import { fakeSessions } from './support/fake-sessions.ts'
import { fakeVoice } from './support/fake-voice.ts'
import type { FakeVoice } from './support/fake-voice.ts'
import { renderPage } from './support/render-page.tsx'

beforeEach(() => {
  localStorage.clear()
})

interface Asked {
  readonly gateway: FakeGateway
  readonly output: FakeVoice
  readonly sessions: CurrentSessions
  readonly page: RenderResult
}

const popup = (): HTMLElement | null => screen.queryByRole('dialog')
const message = (): HTMLElement => screen.getByRole('textbox', { name: 'Message' })
const state = (): string | undefined =>
  document.querySelector<HTMLElement>('.companions')?.dataset['state']
const waits = (): boolean =>
  screen
    .queryAllByRole('status')
    .some(({ textContent }) => textContent === 'The agent is waiting for your answer')
const press = async (label: string): Promise<void> => {
  await userEvent.click(screen.getByRole('button', { name: label }))
}

function ask(gateway: FakeGateway, id: string, request: Payload = {}): void {
  act(() => {
    gateway.ask(id, { command: `echo ${id}`, description: 'runs a script', ...request })
  })
}

// A turn that calls the terminal and waits for the user's approval of it
async function asked(request: Payload = {}): Promise<Asked> {
  const gateway = fakeGateway()
  const output = fakeVoice()
  const sessions = fakeSessions()
  const page = renderPage({ gateway, output, sessions })
  await userEvent.type(await screen.findByRole('textbox', { name: 'Message' }), 'hello{Enter}')
  act(() => {
    gateway.emit('tool.start', { tool_id: 'call-1', name: 'terminal' })
  })
  ask(gateway, 'first', request)
  expect(popup()).not.toBeNull()
  return { gateway, output, sessions, page }
}

it('names the tool and what it will do, with a button for each answer Hermes offers', async () => {
  await asked({ choices: ['once', 'deny', 'session', 'always'], why: 'No rule covers it.' })
  expect(popup()?.textContent).toMatch(/terminal.*runs a script.*echo first.*No rule covers it\./u)
  const answers = within(popup()!).getAllByRole('button')
  expect(answers.map(({ textContent }) => textContent)).toStrictEqual([
    'Allow once',
    'Allow for this session',
    'Always allow',
    'Deny',
  ])
})

it('offers only the answers that Hermes does', async () => {
  await asked({ choices: ['once', 'deny'] })
  expect(within(popup()!).getAllByRole('button')).toHaveLength(2)
  expect(screen.queryByRole('button', { name: 'Always allow' })).toBeNull()
})

it('says whom a message goes to, and as whom', async () => {
  await asked({
    effect: { action: 'send', recipients: ['a@example.com'], account: 'me@example.com' },
  })
  expect(popup()?.textContent).toMatch(/Sends to.*a@example\.com.*Acts as.*me@example\.com/u)
})

it.each([
  ['Allow once', 'once'],
  ['Allow for this session', 'session'],
  ['Deny', 'deny'],
])('sends "%s", closes, and hears the rest of the turn', async (label, choice) => {
  const { gateway } = await asked({ choices: ['once', 'deny', 'session', 'always'] })
  await press(label)
  expect(gateway.answers()).toStrictEqual([{ id: 'first', choice }])
  expect(popup()).toBeNull()
  expect(state()).toBe('thinking')
  act(() => {
    gateway.emit('tool.complete', { tool_id: 'call-1' })
    gateway.say('That is done.')
    gateway.finish()
  })
  expect(screen.getByRole('region', { name: 'Transcript' }).textContent).toContain('That is done.')
})

it('asks a second time before it sends "Always allow", and can go back', async () => {
  const { gateway } = await asked({ choices: ['once', 'deny', 'session', 'always'] })
  await press('Always allow')
  expect(gateway.answers()).toStrictEqual([])
  expect(popup()?.textContent).toContain('will run without asking in every later conversation')
  await press('Back')
  expect(gateway.answers()).toStrictEqual([])
  await press('Always allow')
  await press('Yes, always allow')
  expect(gateway.answers()).toStrictEqual([{ id: 'first', choice: 'always' }])
  expect(popup()).toBeNull()
})

it('asks the next request afresh after an "Always allow" that was not confirmed', async () => {
  const { gateway } = await asked({ choices: ['once', 'always'] })
  ask(gateway, 'second', { choices: ['once', 'always'] })
  await press('Always allow')
  act(() => {
    gateway.withdraw('first')
  })
  expect(popup()?.textContent).toContain('echo second')
  expect(screen.queryByRole('button', { name: 'Yes, always allow' })).toBeNull()
  expect(gateway.answers()).toStrictEqual([])
})

it('allows every job that a schedule lists, having shown them', async () => {
  const jobs = [
    { index: 1, name: 'Tea', summary: 'Daily at four' },
    { index: 2, name: 'Bins', summary: 'Every Monday' },
  ]
  const { gateway } = await asked({ jobs })
  expect(popup()?.textContent).toMatch(/Tea.*Daily at four.*Bins.*Every Monday/u)
  await press('Allow once')
  expect(gateway.answers()).toStrictEqual([{ id: 'first', choice: 'once', include: [1, 2] }])
})

it('keeps the avatar thinking and the text box waiting while it is up, even as the voice sounds', async () => {
  const { gateway, output } = await asked()
  act(() => {
    gateway.say('Let me look at that. And')
  })
  await act(output.make)
  expect(output.playing()).toBe('Let me look at that.')
  expect(state()).toBe('thinking')
  expect(waits()).toBe(true)
  await press('Deny')
  expect(state()).toBe('talking')
  expect(waits()).toBe(false)
})

it('goes when the request is withdrawn or answered elsewhere, and when its turn ends', async () => {
  const { gateway } = await asked()
  act(() => {
    gateway.withdraw('first')
  })
  expect(popup()).toBeNull()
  ask(gateway, 'second')
  expect(popup()?.textContent).toContain('echo second')
  act(() => {
    gateway.finish()
  })
  expect(popup()).toBeNull()
})

it('asks one request after another, and takes the second press of a double click for neither', async () => {
  const { gateway } = await asked()
  ask(gateway, 'second')
  expect(popup()?.textContent).toContain('echo first')
  await userEvent.dblClick(screen.getByRole('button', { name: 'Allow once' }))
  expect(gateway.answers()).toStrictEqual([{ id: 'first', choice: 'once' }])
  expect(popup()?.textContent).toContain('echo second')
  expect(document.activeElement).toBe(popup())
})

it('stays, and says why, when the answer did not reach Hermes', async () => {
  const { gateway } = await asked()
  gateway.failNext('approval.respond', 'The gateway is not connected.')
  await press('Allow once')
  expect(screen.getByRole('alert').textContent).toBe('The gateway is not connected.')
  expect(state()).toBe('thinking')
  await press('Allow once')
  expect(popup()).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('closes on an answer that Hermes no longer waits for', async () => {
  const { gateway } = await asked()
  gateway.withdraw('first', false)
  await press('Allow once')
  expect(gateway.answers()).toStrictEqual([])
  expect(popup()).toBeNull()
})

it('shows again when the page reopens while it waits', async () => {
  const { gateway, sessions, page } = await asked()
  page.unmount()
  expect(popup()).toBeNull()
  renderPage({ gateway, sessions })
  expect((await screen.findByRole('dialog')).textContent).toMatch(/terminal.*echo first/u)
  expect(state()).toBe('thinking')
  await press('Allow once')
  expect(gateway.answers()).toStrictEqual([{ id: 'first', choice: 'once' }])
  expect(popup()).toBeNull()
})

it('takes the focus as it opens, off the answers, and gives it back as it closes', async () => {
  await asked()
  expect(document.activeElement).toBe(popup())
  await userEvent.keyboard(' {Enter}{Escape}')
  expect(popup()).not.toBeNull()
  await userEvent.tab()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Allow once' }))
  await userEvent.keyboard('{Enter}')
  expect(popup()).toBeNull()
  await waitFor(() => {
    expect(document.activeElement).toBe(message())
  })
})

it('goes when the user sends another message, which interrupts the turn', async () => {
  const { gateway } = await asked()
  await userEvent.type(message(), 'never mind{Enter}')
  expect(popup()).toBeNull()
  expect(gateway.answers()).toStrictEqual([])
})

it('goes when the user speaks, which interrupts the turn', async () => {
  await asked()
  await press('Speak')
  await waitFor(() => {
    expect(popup()).toBeNull()
  })
})

it('goes when the user starts a new conversation', async () => {
  await asked()
  await press('New conversation')
  expect(popup()).toBeNull()
  expect(state()).toBe('idle')
})

it('stays when a message that would have interrupted the turn was not taken', async () => {
  const { gateway } = await asked()
  gateway.failNext('session.interrupt', 'The gateway is not connected.')
  await userEvent.type(message(), 'never mind{Enter}')
  expect(popup()?.textContent).toContain('echo first')
})
