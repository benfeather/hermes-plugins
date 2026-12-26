// A stand-in for the gateway behind the Webapp's plugin SDK: sessions held in memory, whose turns the
// test plays by hand, with Hermes' answers and its order of events.
import type { GatewayEvent, host } from '@hermes/plugin-sdk'

/** The fields of an event, or of a stored message. */
export type Payload = NonNullable<GatewayEvent['payload']>
type Listener = (event: GatewayEvent) => void

interface Session {
  readonly storedId: string
  readonly profile: string
  readonly messages: Payload[]
  liveId: string | undefined
  /** The running turn's reply so far, or undefined between turns. */
  said: string | undefined
  /** An interrupted turn ends only when the agent notices, after the call has answered. */
  interrupted: boolean
}

/** A stored session, as a check reads it back. */
export interface StoredSession {
  readonly id: string
  readonly profile: string
  readonly messages: readonly Payload[]
}

/** The stand-in: what the page calls, and what a test plays and reads. */
export interface FakeGateway extends Pick<typeof host, 'request' | 'onEvent'> {
  /** Sends an event of the session that last took a message or was opened. */
  readonly emit: (type: string, payload?: Payload) => void
  /** Streams a piece of the running turn's reply. */
  readonly say: (text: string) => void
  /** Ends the running turn, storing its reply. */
  readonly finish: (payload?: Payload) => void
  /** Stores a message as the normal chat would. */
  readonly store: (storedId: string, message: Payload) => void
  readonly remove: (storedId: string) => void
  /** Lets go of every live session, as Hermes does with one left idle. */
  readonly dropLive: () => void
  /** Makes the next call of a method fail. */
  readonly failNext: (method: string, message: string) => void
  readonly listenerCount: () => number
  /** The sessions with a message, oldest first, which is what Hermes lists. */
  readonly stored: () => readonly StoredSession[]
}

interface State {
  readonly sessions: Session[]
  readonly listeners: Set<readonly [type: string, listener: Listener]>
  made: number
  latest: Session | undefined
}

function refusal(message: string, code: number): Error {
  return Object.assign(new Error(message), { code })
}

function emitTo(state: State, session: Session, type: string, payload: Payload = {}): void {
  if (session.liveId === undefined) throw new Error('The session is not live.')
  const event = { type, session_id: session.liveId, payload }
  for (const [heard, listener] of state.listeners) {
    if (heard === '*' || heard === type) listener(event)
  }
}

function goLive(state: State, session: Session): string {
  state.made += 1
  state.latest = session
  session.liveId ??= `live-${state.made}`
  return session.liveId
}

function liveSession(state: State, params: Payload): Session {
  const session = state.sessions.find(({ liveId }) => liveId === params['session_id'])
  if (session === undefined) throw refusal('not_found', 4001)
  state.latest = session
  return session
}

function latestOf(state: State): Session {
  if (state.latest === undefined) throw new Error('No session was opened.')
  return state.latest
}

function startTurn(state: State, session: Session, user: string): void {
  session.messages.push({ role: 'user', text: user })
  session.said = ''
  emitTo(state, session, 'message.start')
}

function endTurn(state: State, session: Session, payload: Payload): void {
  session.said = undefined
  session.interrupted = false
  emitTo(state, session, 'message.complete', payload)
}

const methods: Readonly<Record<string, (state: State, params: Payload) => unknown>> = {
  'session.create': (state, { profile }) => {
    const session: Session = {
      storedId: `stored-${state.sessions.length + 1}`,
      profile: String(profile),
      messages: [],
      liveId: undefined,
      said: undefined,
      interrupted: false,
    }
    state.sessions.push(session)
    return { session_id: goLive(state, session), stored_session_id: session.storedId }
  },
  'session.resume': (state, params) => {
    const { profile, session_id: storedId } = params
    const session = state.sessions.find(
      (one) => one.storedId === storedId && one.profile === profile,
    )
    if (session === undefined) throw refusal('not_found', 4001)
    return {
      session_id: goLive(state, session),
      // As stored, where only the display projection has a `text`
      messages: session.messages.map(({ text, ...row }) => ({ ...row, content: text })),
      display_messages: params['display_projection'] === true ? [...session.messages] : undefined,
      running: session.said !== undefined,
    }
  },
  'session.interrupt': (state, params) => {
    const session = liveSession(state, params)
    session.interrupted = session.said !== undefined
    return { status: 'interrupted' }
  },
  'prompt.submit': (state, params) => {
    const session = liveSession(state, params)
    const text = String(params['text'])
    if (session.said === undefined) {
      startTurn(state, session, text)
      return { status: 'streaming' }
    }
    if (params['queued'] !== true) return { status: 'redirected' }
    if (session.interrupted) {
      endTurn(state, session, { status: 'interrupted', text: session.said })
      startTurn(state, session, text)
    }
    return { status: 'queued' }
  },
}

/**
 * Creates a gateway with no sessions.
 * @returns The gateway.
 */
export function fakeGateway(): FakeGateway {
  const state: State = { sessions: [], listeners: new Set(), made: 0, latest: undefined }
  const { sessions, listeners } = state
  const failures = new Map<string, string>()
  return {
    request: async (method, params = {}) => {
      await Promise.resolve()
      const failure = failures.get(method)
      if (failures.delete(method)) throw refusal(failure ?? '', 5000)
      const run = methods[method]
      if (run === undefined) throw refusal(`unknown method: ${method}`, -32_601)
      return run(state, params)
    },
    onEvent: (type, listener) => {
      const entry = [type, listener] as const
      listeners.add(entry)
      return () => {
        listeners.delete(entry)
      }
    },
    emit: (type, payload) => {
      emitTo(state, latestOf(state), type, payload)
    },
    say: (text) => {
      const session = latestOf(state)
      if (session.said !== undefined) session.said += text
      emitTo(state, session, 'message.delta', { text })
    },
    finish: (payload = {}) => {
      const session = latestOf(state)
      const text = session.said ?? ''
      if (text !== '') session.messages.push({ role: 'assistant', text })
      endTurn(state, session, { status: 'complete', text, ...payload })
    },
    store: (storedId, message) => {
      sessions.find((session) => session.storedId === storedId)?.messages.push(message)
    },
    remove: (storedId) => {
      const index = sessions.findIndex((session) => session.storedId === storedId)
      sessions.splice(index, 1)
    },
    dropLive: () => {
      for (const session of sessions) session.liveId = undefined
    },
    failNext: (method, message) => {
      failures.set(method, message)
    },
    listenerCount: () => listeners.size,
    stored: () =>
      sessions
        .filter(({ messages }) => messages.length > 0)
        .map(({ storedId: id, profile, messages }) => ({ id, profile, messages })),
  }
}
