// A stand-in for the gateway behind the Webapp's plugin SDK.
import type { GatewayEvent, host } from '@hermes/plugin-sdk'

/** The fields of an event, or of a stored message. */
export type Payload = NonNullable<GatewayEvent['payload']>
type Listener = (event: GatewayEvent) => void

interface Session {
  readonly storedId: string
  readonly profile: string
  readonly messages: Payload[]
  liveId: string | undefined
  said: string | undefined
  interrupted: boolean
  approvals: Payload[]
  readonly calls: Map<string, string>
}

/** An answer to an approval, as the page sent it. */
export interface Answer {
  readonly id: string
  readonly choice: unknown
  readonly include?: unknown
}

/** A stored session, as a check reads it back. */
export interface StoredSession {
  readonly id: string
  readonly profile: string
  readonly messages: readonly Payload[]
}

/** The stand-in: what the page calls, and what a test plays and reads. */
export interface FakeGateway extends Pick<typeof host, 'request' | 'onEvent' | 'state'> {
  /** Cuts the connection: calls fail and events go unheard, while what runs in Hermes runs on. */
  readonly disconnect: () => void
  readonly reconnect: () => void
  /** Sends an event of the session that last took a message or was opened. */
  readonly emit: (type: string, payload?: Payload) => void
  /** Streams a piece of the running turn's reply. */
  readonly say: (text: string) => void
  /** Ends the running turn, storing its reply. */
  readonly finish: (payload?: Payload) => void
  /** Makes the running turn wait for the user's approval of a tool call. */
  readonly ask: (id: string, request?: Payload) => void
  /** Ends a wait for an approval with no answer from the page, which may miss the event that says so. */
  readonly withdraw: (id: string, heard?: boolean) => void
  /** The page's answers to approvals, oldest first. */
  readonly answers: () => readonly Answer[]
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

interface Connection {
  state: string
  readonly listeners: Set<(state: string) => void>
}

function moveTo(connection: Connection, state: string): void {
  connection.state = state
  for (const listener of connection.listeners) listener(state)
}

async function reach({ state }: Connection): Promise<void> {
  await Promise.resolve()
  if (state !== 'open') throw new Error('gateway not connected')
}

function connectionOf(
  connection: Connection,
): Pick<FakeGateway, 'state' | 'disconnect' | 'reconnect'> {
  return {
    state: {
      gateway: {
        get: () => connection.state,
        listen: (listener) => {
          connection.listeners.add(listener)
          return () => {
            connection.listeners.delete(listener)
          }
        },
      },
    },
    disconnect: () => {
      moveTo(connection, 'closed')
    },
    reconnect: () => {
      moveTo(connection, 'connecting')
      moveTo(connection, 'open')
    },
  }
}

interface State {
  readonly sessions: Session[]
  readonly listeners: Set<readonly [type: string, listener: Listener]>
  readonly answers: Answer[]
  readonly connection: Connection
  made: number
  latest: Session | undefined
}

function refusal(message: string, code: number): Error {
  return Object.assign(new Error(message), { code })
}

function emitTo(state: State, session: Session, type: string, payload: Payload = {}): void {
  if (session.liveId === undefined) throw new Error('The session is not live.')
  if (state.connection.state !== 'open') return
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

function settle(state: State, session: Session, id: unknown): void {
  session.approvals = session.approvals.filter((approval) => approval['prompt_id'] !== id)
  emitTo(state, session, 'approval.settled', { prompt_id: id })
}

function openCalls({ calls }: Session): readonly Payload[] {
  const made = [...calls].map(([id, name]) => ({ id, type: 'function', function: { name } }))
  return made.length === 0 ? [] : [{ role: 'assistant', content: '', tool_calls: made }]
}

function startTurn(state: State, session: Session, user: string): void {
  session.messages.push({ role: 'user', text: user })
  session.said = ''
  emitTo(state, session, 'message.start')
}

function endTurn(state: State, session: Session, payload: Payload): void {
  session.said = undefined
  session.interrupted = false
  session.approvals = []
  session.calls.clear()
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
      approvals: [],
      calls: new Map(),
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
      messages: [
        ...session.messages.map(({ text, ...row }) => ({ ...row, content: text })),
        ...openCalls(session),
      ],
      display_messages: params['display_projection'] === true ? [...session.messages] : undefined,
      running: session.said !== undefined,
      prompts: [...session.approvals],
    }
  },
  'approval.respond': (state, params) => {
    const session = liveSession(state, params)
    const { request_id: id, choice, include } = params
    if (!session.approvals.some((approval) => approval['prompt_id'] === id)) {
      return { status: 'already_resolved', prompt_id: id }
    }
    state.answers.push({ id: String(id), choice, ...(include === undefined ? {} : { include }) })
    settle(state, session, id)
    return { status: 'resolved', prompt_id: id }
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

function noteCall({ calls }: Session, type: string, payload: Payload = {}): void {
  const id = String(payload['tool_id'])
  if (type === 'tool.start') calls.set(id, String(payload['name']))
  if (type === 'tool.complete') calls.delete(id)
}

function eventsOf(state: State): Pick<FakeGateway, 'emit' | 'ask' | 'withdraw' | 'answers'> {
  return {
    emit: (type, payload) => {
      const session = latestOf(state)
      noteCall(session, type, payload)
      emitTo(state, session, type, payload)
    },
    ask: (id, request) => {
      const session = latestOf(state)
      const approval = { kind: 'approval', prompt_id: id, choices: ['once', 'deny'], ...request }
      session.approvals.push(approval)
      emitTo(state, session, 'approval.request', approval)
    },
    withdraw: (id, heard = true) => {
      const session = latestOf(state)
      if (heard) settle(state, session, id)
      else session.approvals = session.approvals.filter((one) => one['prompt_id'] !== id)
    },
    answers: () => state.answers,
  }
}

/**
 * Creates a gateway with no sessions.
 * @returns The gateway.
 */
export function fakeGateway(): FakeGateway {
  const state: State = {
    sessions: [],
    listeners: new Set(),
    answers: [],
    connection: { state: 'open', listeners: new Set() },
    made: 0,
    latest: undefined,
  }
  const { sessions, listeners } = state
  const failures = new Map<string, string>()
  return {
    request: async (method, params = {}) => {
      await reach(state.connection)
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
    ...eventsOf(state),
    ...connectionOf(state.connection),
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
