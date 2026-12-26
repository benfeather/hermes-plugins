// @vitest-environment happy-dom
import { fakeGateway } from '@hermes-plugins/ui/testing/gateway'
import type { FakeGateway } from '@hermes-plugins/ui/testing/gateway'
import { act, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'

import { ChatControls } from '../src/chat-controls.tsx'
import type { State } from '../src/companion.ts'
import type { Conversation } from '../src/conversation.ts'
import { emptyView } from '../src/turn.ts'
import { fakeVoice } from './support/fake-voice.ts'
import type { FakeVoice } from './support/fake-voice.ts'
import { renderPage } from './support/render-page.tsx'

beforeEach(() => {
  localStorage.clear()
})

// Both halves of the indicator: what moves, and what a screen reader is told
const indicator = (): { readonly drawn: boolean; readonly announced: boolean } => ({
  drawn: document.querySelector('.companions-text-box .companions-thinking-dots') !== null,
  announced: screen
    .queryAllByRole('status')
    .some((status) => status.textContent === 'The agent is thinking'),
})
const shown = { drawn: true, announced: true }
const gone = { drawn: false, announced: false }

async function sent(): Promise<{ gateway: FakeGateway; output: FakeVoice }> {
  const gateway = fakeGateway()
  const output = fakeVoice()
  renderPage({ gateway, output })
  await userEvent.type(await screen.findByRole('textbox'), 'hello{Enter}')
  return { gateway, output }
}

// Streams a sentence and the start of another, and plays the first, so the reply is heard
async function hearSentence(gateway: FakeGateway, output: FakeVoice): Promise<void> {
  act(() => {
    gateway.say('The first sentence is here. Second')
  })
  await act(output.make)
}

it('shows it while thinking: from a send, and again when a tool runs after the reply began', async () => {
  const { gateway, output } = await sent()
  expect(indicator()).toStrictEqual(shown)
  await hearSentence(gateway, output)
  act(() => {
    gateway.emit('tool.start', { tool_id: '1', name: 'terminal' })
  })
  await act(output.end)
  await act(output.make)
  await act(output.end)
  expect(indicator()).toStrictEqual(shown)
})

it('takes it away while talking', async () => {
  const { gateway, output } = await sent()
  expect(indicator()).toStrictEqual(shown)
  await hearSentence(gateway, output)
  expect(indicator()).toStrictEqual(gone)
})

it('takes it away once idle, the turn ended', async () => {
  const { gateway } = await sent()
  expect(indicator()).toStrictEqual(shown)
  act(() => {
    gateway.emit('message.complete', { text: '' })
  })
  expect(indicator()).toStrictEqual(gone)
})

// The controls are given the view, since a recording also ends the turn
it('has none while listening', () => {
  const conversation: Conversation = {
    profile: 'default',
    view: () => emptyView,
    follow: () => () => {},
    send: () => Promise.resolve(true),
    startNew: () => Promise.resolve(),
    interrupt: () => Promise.resolve(),
    answer: () => Promise.resolve(),
    listen: () => {},
  }
  const controls = (state: State) => (
    <ChatControls conversation={conversation} view={{ ...emptyView, state }} />
  )
  const page = render(controls('thinking'))
  expect(indicator()).toStrictEqual(shown)
  page.rerender(controls('listening'))
  expect(indicator()).toStrictEqual(gone)
})

it('leaves typing and sending to work while it shows', async () => {
  const { gateway } = await sent()
  const message = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Message' })
  await userEvent.type(message, 'and another')
  expect(message.value).toBe('and another')
  expect(indicator()).toStrictEqual(shown)
  await userEvent.type(message, '{Enter}')
  expect(message.value).toBe('')
  expect(screen.getByRole('region', { name: 'Transcript' }).textContent).toContain('and another')
  expect(gateway.stored()).toMatchObject([
    { messages: [{ text: 'hello' }, { text: 'and another' }] },
  ])
})
