import { fakeGateway } from '@hermes-plugins/ui/testing/gateway'
import type { FakeGateway } from '@hermes-plugins/ui/testing/gateway'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { LOST_AFTER_MS } from '../src/connection.ts'
import { createConversation } from '../src/conversation.ts'
import type { Conversation } from '../src/conversation.ts'
import { appConnectionGateway } from './support/fake-app-connections.ts'
import { fakeSessions } from './support/fake-sessions.ts'
import { fakeVoice } from './support/fake-voice.ts'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const passing = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms)

interface Talk extends Conversation {
  readonly gateway: FakeGateway
  readonly close: () => void
  readonly said: () => readonly string[]
}

function talk(gateway = fakeGateway(), sessions = fakeSessions()): Talk {
  const conversation = createConversation('coder', gateway, sessions, fakeVoice())
  const close = conversation.follow(() => {})
  const said = (): readonly string[] =>
    conversation.view().entries.map((entry) => (entry.role === 'tool' ? entry.name : entry.text))
  return { ...conversation, gateway, close, said }
}

async function lostMidReply(): Promise<Talk> {
  const on = talk()
  await on.send('hello')
  on.gateway.say('Half ')
  on.gateway.ask('1')
  on.gateway.disconnect()
  await passing(LOST_AFTER_MS)
  return on
}

const LOST = /connection to Hermes was lost/u

it('says that the connection was lost during a reply, idle, with nothing left to answer', async () => {
  const { view } = await lostMidReply()
  expect(view()).toMatchObject({ state: 'idle', approvals: [] })
  expect(view().error).toMatch(LOST)
})

it('shows the reply that was finished meanwhile once the connection is back', async () => {
  const { gateway, view, said } = await lostMidReply()
  gateway.say('a reply.')
  gateway.finish()
  gateway.reconnect()
  await passing(0)
  expect(view()).toMatchObject({ state: 'idle', error: undefined })
  expect(said()).toStrictEqual(['hello', 'Half a reply.'])
})

it('follows the turn that still runs once the connection is back, and asks again', async () => {
  const { gateway, view, said } = await lostMidReply()
  gateway.reconnect()
  await passing(0)
  expect(view()).toMatchObject({ state: 'thinking', error: undefined, approvals: [{ id: '1' }] })
  gateway.say('a reply.')
  gateway.finish()
  expect(said()).toStrictEqual(['hello', 'Half a reply.'])
})

it('takes away the apps to connect, and shows them as far as they got once it is back', async () => {
  const gateway = appConnectionGateway()
  const { view, send } = talk(gateway)
  await send('hello')
  gateway.askToConnect('op', { targets: [{ name: 'notes' }, { name: 'diary' }] })
  gateway.move('notes', { state: 'connected' })
  gateway.disconnect()
  await passing(LOST_AFTER_MS)
  expect(view()).toMatchObject({ state: 'idle', appConnection: undefined })
  gateway.reconnect()
  await passing(0)
  expect(view()).toMatchObject({
    state: 'thinking',
    appConnection: { id: 'op', targets: [{ state: 'connected' }, { state: 'pending' }] },
  })
})

it('says nothing of a drop that the Webapp mends at once, and follows the reply on', async () => {
  const { gateway, view, said, send } = talk()
  await send('hello')
  gateway.say('Half ')
  gateway.disconnect()
  await passing(LOST_AFTER_MS / 2)
  gateway.reconnect()
  await passing(LOST_AFTER_MS)
  expect(view()).toMatchObject({ state: 'thinking', error: undefined })
  gateway.say('a reply.')
  expect(said()).toStrictEqual(['hello', 'Half a reply.'])
})

it('reads the session again when a short drop lost some of its events', async () => {
  const { gateway, view, send } = talk()
  await send('hello')
  gateway.disconnect()
  gateway.finish({ text: 'Hi.' })
  gateway.reconnect()
  gateway.emit('session.replay_gap')
  await passing(0)
  expect(view()).toMatchObject({ state: 'idle', turn: 'none', error: undefined })
})

it.each([
  ['a message', (on: Talk) => on.send('more')],
  ['a new conversation', (on: Talk) => on.startNew()],
])('keeps the conversation, and says why, when %s meets a lost connection', async (_, act) => {
  const on = await lostMidReply()
  await act(on)
  expect(on.view().state).toBe('idle')
  expect(on.view().error).toMatch(LOST)
  expect(on.said()).toStrictEqual(['hello', 'Half '])
  on.gateway.reconnect()
  await passing(0)
  expect(on.view()).toMatchObject({ state: 'thinking', turn: 'running' })
})

it('opens the session once the Webapp first connects, with no word of a lost connection', async () => {
  const first = talk()
  await first.send('hello')
  first.gateway.finish()
  const stored = first.gateway.stored()[0]!.id
  first.close()
  const states = {
    state: 'connecting',
    listener: (state: string): void => {
      expect(state).toBe('open')
    },
  }
  const early: FakeGateway = {
    ...first.gateway,
    state: {
      gateway: {
        get: () => states.state,
        listen: (listener) => {
          states.listener = listener
          return () => {}
        },
      },
    },
    request: (method, params) =>
      states.state === 'open'
        ? first.gateway.request(method, params)
        : Promise.reject(new Error('Hermes gateway unavailable')),
  }
  const on = talk(early, fakeSessions({ coder: stored }))
  await passing(LOST_AFTER_MS)
  expect(on.view().error).not.toMatch(LOST)
  states.state = 'open'
  states.listener('open')
  await passing(0)
  expect(on.said()).toStrictEqual(['hello'])
  expect(on.view().error).toBeUndefined()
})

it('says nothing more once nothing follows it', async () => {
  const { gateway, view, send, close } = talk()
  await send('hello')
  gateway.disconnect()
  close()
  await passing(LOST_AFTER_MS)
  expect(view().error).toBeUndefined()
})
