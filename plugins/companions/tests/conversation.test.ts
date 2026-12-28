import { fakeGateway } from '@hermes-plugins/ui/testing/gateway'
import type { FakeGateway } from '@hermes-plugins/ui/testing/gateway'
import { expect, it } from 'vitest'

import { createConversation } from '../src/conversation.ts'
import type { Conversation } from '../src/conversation.ts'
import type { State } from '../src/companion.ts'
import type { CurrentSessions } from '../src/current-sessions.ts'
import { appConnectionGateway } from './support/fake-app-connections.ts'
import { fakeSessions } from './support/fake-sessions.ts'
import { fakeVoice } from './support/fake-voice.ts'
import type { FakeVoice } from './support/fake-voice.ts'

interface Talk extends Conversation {
  readonly gateway: FakeGateway
  readonly voice: FakeVoice
  readonly sessions: CurrentSessions
  readonly states: readonly State[]
  readonly lines: () => readonly string[]
  readonly close: () => void
}

function talk(
  profile = 'coder',
  gateway = fakeGateway(),
  sessions: CurrentSessions = fakeSessions(),
): Talk {
  const voice = fakeVoice()
  const conversation = createConversation(profile, gateway, sessions, voice)
  const states: State[] = ['idle']
  const close = conversation.follow(() => {
    const { state } = conversation.view()
    if (states.at(-1) !== state) states.push(state)
  })
  const lines = (): readonly string[] =>
    conversation
      .view()
      .entries.map((entry) =>
        entry.role === 'tool'
          ? `${entry.name}${entry.running ? '…' : ''}`
          : `${entry.role}: ${entry.text}`,
      )
  return { ...conversation, gateway, voice, sessions, states, lines, close }
}

async function reopened({ gateway, sessions }: Talk, profile = 'coder'): Promise<Talk> {
  const again = talk(profile, gateway, sessions)
  await settled()
  return again
}

async function settled(): Promise<void> {
  await new Promise((resolve) => {
    setImmediate(resolve)
  })
}

it('streams the reply, thinking until it is heard', async () => {
  const { gateway, voice, view, send, states, lines } = talk()
  await send('hello')
  expect(view().state).toBe('thinking')
  gateway.say('Hi ')
  gateway.say('there.')
  expect(lines()).toStrictEqual(['user: hello', 'agent: Hi there.'])
  expect(view()).toMatchObject({ state: 'thinking', reply: '' })
  gateway.finish()
  await voice.make()
  expect(view()).toMatchObject({ state: 'talking', reply: 'Hi there.' })
  await voice.end()
  expect(view()).toMatchObject({ state: 'idle', reply: '' })
  expect(states).toStrictEqual(['idle', 'thinking', 'talking', 'idle'])
})

it('stores the message in a session of the profile, recorded before its first turn', async () => {
  const { gateway, sessions, send } = talk('coder')
  let recorded: Promise<string | undefined> | undefined
  gateway.onEvent('message.start', () => {
    recorded = sessions.read('coder')
  })
  await send('hello')
  const [stored] = gateway.stored()
  expect(stored).toMatchObject({ profile: 'coder', messages: [{ role: 'user', text: 'hello' }] })
  await expect(recorded).resolves.toBe(stored!.id)
})

it('resumes the current session, with what the normal chat added to it', async () => {
  const first = talk()
  await first.send('hello')
  first.gateway.say('Hi.')
  first.gateway.finish()
  first.close()
  const { id } = first.gateway.stored()[0]!
  first.gateway.store(id, { role: 'user', text: 'from the chat' })
  first.gateway.store(id, { role: 'user', text: 'Model changed.', display_kind: 'model_switch' })
  first.gateway.store(id, { role: 'tool', name: 'terminal' })
  first.gateway.store(id, { role: 'assistant', text: 'Done.' })

  const again = await reopened(first)
  expect(again.lines()).toStrictEqual([
    'user: hello',
    'agent: Hi.',
    'user: from the chat',
    'terminal',
    'agent: Done.',
  ])
  expect(again.view()).toMatchObject({ state: 'idle', reply: '' })
  await again.send('more')
  expect(again.gateway.stored()).toHaveLength(1)
})

it('drops a marker that an interruption cut off from the stored reply alone', async () => {
  const first = talk()
  await first.send('hello')
  first.gateway.finish()
  first.close()
  const { id } = first.gateway.stored()[0]!
  first.gateway.store(id, {
    role: 'assistant',
    text: '[face:sad] Good. [face:ha',
    row_id: 3,
    display_metadata: { interrupted: true },
  })
  first.gateway.store(id, { role: 'assistant', text: 'The type is [face:ha', row_id: 4 })
  const again = await reopened(first)
  expect(again.lines()).toStrictEqual([
    'user: hello',
    'agent: Good. ',
    'agent: The type is [face:ha',
  ])
})

it('follows a turn that still runs when it opens', async () => {
  const first = talk()
  await first.send('hello')
  first.gateway.say('Half ')
  first.close()
  const again = await reopened(first)
  expect(again.view().state).toBe('thinking')
  again.gateway.say('a reply.')
  again.gateway.finish()
  expect(again.lines()).toStrictEqual(['user: hello', 'agent: Half a reply.'])
})

it('starts another session for a new conversation, and keeps the old one', async () => {
  const { gateway, send, startNew, lines } = talk()
  await send('old')
  gateway.finish()
  await startNew()
  expect(lines()).toStrictEqual([])
  await send('new')
  expect(gateway.stored().map(({ messages }) => messages[0]?.['text'])).toStrictEqual([
    'old',
    'new',
  ])
})

// Hermes ends an interrupted turn by itself, and names the submission that a running turn answers
function endingGateway(gateway: FakeGateway = fakeGateway()): FakeGateway {
  let submitted: unknown
  return {
    ...gateway,
    request: async (method, params) => {
      if (method === 'prompt.submit') submitted = params?.['submission_id']
      const answer = await gateway.request(method, params)
      if (method === 'session.interrupt') gateway.finish({ status: 'interrupted' })
      if (method !== 'session.resume' || typeof answer !== 'object') return answer
      return { ...answer, pending: [{ status: 'started', input_id: submitted }] }
    },
  }
}

function leftBehind({ gateway }: Talk): Promise<unknown> {
  const { id, profile } = gateway.stored()[0]!
  return gateway.request('session.resume', { session_id: id, profile })
}

it('stops the turn it leaves for a new conversation, and the tool call that waits in it', async () => {
  const on = talk('coder', endingGateway())
  await on.send('old')
  on.gateway.ask('1')
  await on.startNew()
  expect(on.view()).toMatchObject({ entries: [], state: 'idle', approvals: [] })
  await expect(leftBehind(on)).resolves.toMatchObject({ running: false, prompts: [] })
})

it('stops the turn that waits for an app to be connected for a new conversation', async () => {
  const gateway = appConnectionGateway()
  const on = talk('coder', endingGateway(gateway))
  await on.send('old')
  gateway.askToConnect('op', { targets: [{ name: 'notes' }] })
  expect(on.view().appConnection).toBeDefined()
  await on.startNew()
  expect(on.view()).toMatchObject({ entries: [], state: 'idle', appConnection: undefined })
  await expect(leftBehind(on)).resolves.toMatchObject({ running: false })
})

it('stops a turn of its own that it found running when it opened', async () => {
  const first = talk('coder', endingGateway())
  await first.send('old')
  first.close()
  const again = await reopened(first)
  await again.startNew()
  await expect(leftBehind(again)).resolves.toMatchObject({ running: false })
})

it('leaves a turn of the normal chat running', async () => {
  const on = talk('coder', endingGateway())
  await on.send('old')
  on.gateway.finish()
  // The stand-in's first live session
  await on.gateway.request('prompt.submit', { session_id: 'live-1', text: 'theirs' })
  on.gateway.emit('message.start', { user_submission_id: 'x' })
  await on.startNew()
  await expect(leftBehind(on)).resolves.toMatchObject({ running: true })
})

it('stops a turn that has yet to start once it does', async () => {
  const gateway = fakeGateway()
  const stopped: string[] = []
  let starts = false
  const slow: FakeGateway = {
    ...gateway,
    request: (method, params) => {
      if (method === 'session.interrupt') stopped.push(starts ? 'second' : 'first')
      // Until the first turn has wound down, the second message is only queued
      const winding = method === 'session.interrupt' && !starts
      return winding ? Promise.resolve({}) : gateway.request(method, params)
    },
  }
  const on = talk('coder', slow)
  await on.send('first')
  await on.send('second')
  const left = on.startNew()
  await settled()
  expect(on.lines()).not.toStrictEqual([])
  starts = true
  gateway.emit('message.start')
  await left
  expect(stopped).toStrictEqual(['first', 'second'])
  expect(on.lines()).toStrictEqual([])
})

it('sends to a Hermes that takes no submission ID', async () => {
  const gateway = fakeGateway()
  const old: FakeGateway = {
    ...gateway,
    request: (method, params = {}) =>
      'submission_id' in params
        ? Promise.reject(
            Object.assign(new Error(`invalid params for ${method}: submission_id: extra`), {
              code: 4000,
            }),
          )
        : gateway.request(method, params),
  }
  const { send, lines } = talk('coder', old)
  await expect(send('hello')).resolves.toBe(true)
  expect(lines()).toStrictEqual(['user: hello'])
})

it('hears nothing of the session it left', async () => {
  const { gateway, send, startNew, view } = talk()
  await send('old')
  await startNew()
  gateway.say('Too late.')
  expect(view()).toMatchObject({ entries: [], state: 'idle' })
})

it('keeps a session for each profile', async () => {
  const coder = talk('coder')
  await coder.send('for coder')
  coder.close()
  const other = await reopened(coder, 'default')
  expect(other.lines()).toStrictEqual([])
  await other.send('for default')
  other.close()
  const again = await reopened(coder, 'coder')
  expect(again.lines()).toStrictEqual(['user: for coder'])
})

it('thinks while a tool runs, and names it between the texts around it', async () => {
  const { gateway, voice, send, states, lines, view } = talk()
  await send('look')
  gateway.say('Let me look.')
  gateway.emit('message.interim', { text: 'Let me look.', already_streamed: true })
  gateway.emit('tool.start', { tool_id: '1', name: 'terminal' })
  expect(lines().at(-1)).toBe('terminal…')
  await voice.make()
  await voice.end()
  expect(view().state).toBe('thinking')
  gateway.emit('tool.complete', { tool_id: '1', name: 'terminal' })
  gateway.emit('message.delta', { text: 'Found it.' })
  gateway.finish({ text: 'Found it.' })
  await voice.make()
  await voice.end()
  expect(voice.played).toStrictEqual(['Let me look.', 'Found it.'])
  expect(lines()).toStrictEqual([
    'user: look',
    'agent: Let me look.',
    'terminal',
    'agent: Found it.',
  ])
  expect(states).toStrictEqual(['idle', 'thinking', 'talking', 'thinking', 'talking', 'idle'])
})

it('shows text that was not streamed, once', async () => {
  const { gateway, voice, send, lines } = talk()
  await send('one')
  gateway.emit('message.interim', { text: 'Whole.', already_streamed: false })
  gateway.finish({ text: 'Whole.', response_previewed: true })
  expect(voice.asked).toStrictEqual([['coder', 'Whole.']])
  await send('two')
  gateway.finish({ text: 'At the end.' })
  expect(voice.asked.at(-1)).toStrictEqual(['coder', 'At the end.'])
  expect(lines()).toStrictEqual(['user: one', 'agent: Whole.', 'user: two', 'agent: At the end.'])
})

it('ends with the reply as it is stored, when a plugin rewrote it', async () => {
  const { gateway, voice, send, lines } = talk()
  await send('hello')
  gateway.say('[happy] Hi.')
  gateway.finish({ text: 'Hi.' })
  expect(lines().at(-1)).toBe('agent: Hi.')
  expect(voice.asked).toHaveLength(1)
})

it('interrupts the reply in hand, and answers the new message in a turn of its own', async () => {
  const { gateway, voice, send, lines, view } = talk()
  await send('first')
  gateway.say('A long')
  gateway.emit('tool.start', { tool_id: '1', name: 'terminal' })
  await send('second')
  expect(view()).toMatchObject({ state: 'thinking', reply: '' })
  gateway.say('Sure.')
  gateway.finish()
  expect(lines()).toStrictEqual([
    'user: first',
    'agent: A long',
    'terminal',
    'user: second',
    'agent: Sure.',
  ])
  await voice.make()
  await voice.make()
  await voice.end()
  expect(voice.played).toStrictEqual(['Sure.'])
  expect(view().state).toBe('idle')
})

it('drops what the interrupted turn still says before it ends', async () => {
  const gateway = fakeGateway()
  const late: FakeGateway = {
    ...gateway,
    request: async (method, params) => {
      const answer = await gateway.request(method, params)
      if (method === 'session.interrupt') gateway.say(' too late')
      return answer
    },
  }
  const { send, lines, states } = talk('coder', late)
  await send('first')
  gateway.say('Half')
  await send('second')
  expect(lines()).toStrictEqual(['user: first', 'agent: Half', 'user: second'])
  expect(states).toStrictEqual(['idle', 'thinking'])
})

it('shows why a turn failed, idle, until the next message', async () => {
  const { gateway, send, view } = talk()
  await send('hello')
  gateway.finish({ status: 'error', text: 'The account of it.', error: 'HTTP 400' })
  expect(view()).toMatchObject({ state: 'idle', error: 'HTTP 400' })
  await send('again')
  expect(view()).toMatchObject({ state: 'thinking', error: undefined })
})

it('shows a session error outside a turn, idle', async () => {
  const { gateway, send, view } = talk()
  await send('hello')
  gateway.emit('error', { message: 'The agent did not start.' })
  expect(view()).toMatchObject({ state: 'idle', error: 'The agent did not start.' })
})

it('takes back a message the gateway refused, and can send again', async () => {
  const { gateway, send, view, lines } = talk()
  gateway.failNext('prompt.submit', 'The gateway is full.')
  await expect(send('hello')).resolves.toBe(false)
  expect(view()).toMatchObject({ state: 'idle', error: 'The gateway is full.' })
  expect(lines()).toStrictEqual([])
  await expect(send('hello')).resolves.toBe(true)
  expect(lines()).toStrictEqual(['user: hello'])
})

it.each([
  ['an interruption', (on: Talk) => on.interrupt()],
  ['the interruption before a new conversation', (on: Talk) => on.startNew()],
  [
    'a message that would have interrupted it',
    async (on: Talk) => {
      await expect(on.send('second')).resolves.toBe(false)
    },
  ],
])('follows the turn to its end when Hermes refuses %s', async (_, attempt) => {
  const on = talk()
  await on.send('first')
  on.gateway.say('Half ')
  on.gateway.failNext('session.interrupt', 'The gateway is busy.')
  await attempt(on)
  expect(on.view()).toMatchObject({ state: 'thinking', error: 'The gateway is busy.' })
  on.gateway.say('a reply.')
  on.gateway.finish()
  expect(on.lines()).toStrictEqual(['user: first', 'agent: Half a reply.'])
  expect(on.view().state).toBe('idle')
})

it('follows the turn to its end when the new conversation is refused', async () => {
  const sessions = fakeSessions()
  let refuses = false
  const on = talk('coder', fakeGateway(), {
    read: sessions.read,
    write: async (profile, id) => {
      if (refuses) throw new Error('The backend is away.')
      await sessions.write(profile, id)
    },
  })
  await on.send('first')
  on.gateway.say('Half ')
  refuses = true
  await on.startNew()
  expect(on.view()).toMatchObject({ state: 'thinking', error: 'The backend is away.' })
  on.gateway.say('a reply.')
  on.gateway.finish()
  expect(on.lines()).toStrictEqual(['user: first', 'agent: Half a reply.'])
})

it('says why the session did not open, and opens it with the next message', async () => {
  const first = talk()
  await first.send('hello')
  first.gateway.finish()
  first.close()
  first.gateway.failNext('session.resume', 'The gateway is away.')
  const again = await reopened(first)
  expect(again.view().error).toBe('The gateway is away.')
  await again.send('more')
  expect(again.lines()).toStrictEqual(['user: hello', 'user: more'])
})

it('starts anew when the current session was deleted', async () => {
  const first = talk()
  await first.send('hello')
  first.close()
  first.gateway.remove(first.gateway.stored()[0]!.id)
  const again = await reopened(first)
  expect(again.view()).toMatchObject({ entries: [], error: undefined })
  await expect(again.send('more')).resolves.toBe(true)
  expect(again.gateway.stored()).toHaveLength(1)
})

it('opens again a session Hermes let go while it was idle', async () => {
  const { gateway, send, lines } = talk()
  await send('hello')
  gateway.finish()
  gateway.dropLive()
  await expect(send('hours later')).resolves.toBe(true)
  expect(lines()).toStrictEqual(['user: hello', 'user: hours later'])
  expect(gateway.stored()).toHaveLength(1)
})

const LONG = 'The first sentence is here. The second one follows it. The third'

it("is heard before the reply is complete, a sentence at a time, in the profile's voice", async () => {
  const { gateway, voice, send, view } = talk('coder')
  await send('hello')
  gateway.say(LONG)
  await voice.make()
  expect(view()).toMatchObject({ state: 'talking', reply: 'The first sentence is here.' })
  await voice.make()
  await voice.end()
  expect(view()).toMatchObject({ state: 'talking', reply: 'The second one follows it.' })
  await voice.end()
  expect(view()).toMatchObject({ state: 'thinking', reply: '' })
  gateway.say(' ends.')
  gateway.finish()
  expect(voice.asked.map(([profile]) => profile)).toStrictEqual(['coder', 'coder', 'coder'])
})

it('falls silent as soon as another message is sent, whatever the first turn still says', async () => {
  const gateway = fakeGateway()
  const held = Promise.withResolvers<void>()
  const slow: FakeGateway = {
    ...gateway,
    request: async (method, params) => {
      if (method === 'session.interrupt') await held.promise
      return gateway.request(method, params)
    },
  }
  const { voice, send, view } = talk('coder', slow)
  await send('first')
  gateway.say(LONG)
  await voice.make()
  const second = send('second')
  expect(voice.playing()).toBeUndefined()
  expect(view().reply).toBe('')
  gateway.say(' one is late. And a fourth.')
  held.resolve()
  await second
  await voice.make()
  expect(voice.played).toStrictEqual(['The first sentence is here.'])
  gateway.say('An answer to the second.')
  gateway.finish()
  await voice.make()
  expect(voice.played.at(-1)).toBe('An answer to the second.')
})

it.each([
  [
    'a new conversation starts',
    (on: Talk) => {
      void on.startNew()
    },
  ],
  [
    'nothing follows it',
    (on: Talk) => {
      on.close()
    },
  ],
  [
    'the normal chat interrupts the turn',
    (on: Talk) => {
      on.gateway.finish({ status: 'interrupted' })
    },
  ],
])('falls silent when %s', async (_, leave) => {
  const on = talk()
  await on.send('hello')
  on.gateway.say(LONG)
  await on.voice.make()
  expect(on.voice.playing()).toBeDefined()
  leave(on)
  await on.voice.make()
  expect(on.voice.playing()).toBeUndefined()
  expect(on.voice.played).toHaveLength(1)
})

it('says why the voice failed, and shows the reply as text, until the next message', async () => {
  const { gateway, voice, send, view, lines } = talk()
  await send('hello')
  gateway.say(LONG)
  await voice.make(new Error('The voice is away.'))
  gateway.say(' one ends.')
  gateway.finish()
  expect(view()).toMatchObject({
    state: 'idle',
    error: 'The voice is away.',
    reply: 'The third one ends.',
  })
  expect(lines().at(-1)).toBe(`agent: ${LONG} one ends.`)
  await send('again')
  expect(view()).toMatchObject({ error: undefined, reply: '' })
})

it('stops hearing the gateway once nothing follows it', () => {
  const { gateway, close } = talk()
  expect(gateway.listenerCount()).toBe(1)
  close()
  expect(gateway.listenerCount()).toBe(0)
})
