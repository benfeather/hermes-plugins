// What marker-rates.ts reaches: a running dev stack, as the Companions page reaches it, and OpenRouter,
// through a relay on this host that alone holds the key.
// fallow-ignore-file complexity -- scripts have no tests, so its CRAP score assumes no coverage; the gate's lint bounds complexity
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'

import type { GatewayEvent } from '@hermes/plugin-sdk'

import { createCurrentSessions } from '../src/current-sessions.ts'
import type { CurrentSessions } from '../src/current-sessions.ts'
import type { createProfileSession, Gateway } from '../src/session.ts'
import { readMarkers } from '../src/speech/markers.ts'

/**
 * Reads a parsed JSON value as an object.
 * @param value - The value.
 * @returns A copy of the object, or an empty one for anything else.
 */
export function record(value: unknown): Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null ? { ...value } : {}
}

const OPENROUTER = 'https://openrouter.ai/api/v1'
const MAX_CALLS = 800
const TURN_MS = 240_000
const FACE =
  /In this conversation you have an animated face\..*?keep using them, though you see none there\./su

/** What passed through the relay. */
export interface Traffic {
  /** Every model call of the run, Hermes' and the judge's. */
  calls: number
  /** Hermes' calls whose system prompt had the companions' paragraph on the face. */
  withFace: number
  chats: number
  /** Each model Hermes asked for, with the ones OpenRouter says answered. */
  readonly answered: Map<string, Set<string>>
}

/** What the relay sends in place of what Hermes wrote. */
export interface Changes {
  /** Another wording of the face paragraph. */
  readonly face?: string
  /** Whether earlier replies go back with their markers, as the model wrote them. */
  readonly markedHistory?: boolean
}

/** The relay to OpenRouter. */
export interface Relay {
  readonly port: number
  /** The path the relay answers under, which nothing else on this host knows. */
  readonly path: string
  readonly traffic: Traffic
  /** Calls OpenRouter's chat completions, and counts the call. */
  readonly complete: (body: string) => Promise<Response>
  readonly close: () => void
}

// The text of a streamed reply, from the lines OpenRouter sent
function textOf(stream: string): string {
  return stream
    .split('\n')
    .filter((line) => line.startsWith('data: {'))
    .map((line) => {
      const { choices } = record(JSON.parse(line.slice('data: '.length)))
      const first: unknown = Array.isArray(choices) ? choices[0] : undefined
      const { content } = record(record(first)['delta'])
      return typeof content === 'string' ? content : ''
    })
    .join('')
}

// The request with each earlier reply as the model wrote it, found by what stripping leaves of it
function withMarkers(body: string, written: ReadonlyMap<string, string>): string {
  const request = record(JSON.parse(body))
  const { messages } = request
  if (!Array.isArray(messages)) return body
  for (const message of messages) {
    const { role, content } = record(message)
    const raw = typeof content === 'string' ? written.get(content.trim()) : undefined
    if (role === 'assistant' && raw !== undefined && typeof message === 'object') {
      Object.assign(message ?? {}, { content: raw })
    }
  }
  return JSON.stringify(request)
}

async function bodyOf(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of request) if (Buffer.isBuffer(chunk)) chunks.push(chunk)
  return Buffer.concat(chunks).toString()
}

function noteRequest(traffic: Traffic, body: string): Set<string> {
  traffic.chats += 1
  if (FACE.test(body)) traffic.withFace += 1
  const request = record(JSON.parse(body))
  const asked = String(request['model'])
  const answered = traffic.answered.get(asked) ?? new Set<string>()
  traffic.answered.set(asked, answered)
  return answered
}

// Passes OpenRouter's answer on, and notes who OpenRouter says gave it
async function answer(
  response: Response,
  to: ServerResponse,
  models?: Set<string>,
): Promise<string> {
  to.writeHead(response.status, {
    'content-type': response.headers.get('content-type') ?? 'application/json',
  })
  const decoder = new TextDecoder()
  let all = ''
  for await (const chunk of response.body ?? []) {
    const text = decoder.decode(chunk, { stream: true })
    all += text
    const model = /"model":"(?<id>[^"]+)"/u.exec(text)?.groups?.['id']
    if (model !== undefined) models?.add(model)
    to.write(chunk)
  }
  to.end()
  return all
}

// On the loopback address, at a port of the system's choice
async function listen(server: Server): Promise<number> {
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  if (typeof address !== 'object' || address === null) throw new Error('The relay has no port.')
  return address.port
}

/**
 * Starts the relay.
 * @param key - The OpenRouter key.
 * @param changes - What the model is sent in place of what Hermes wrote.
 * @returns The relay, listening on the loopback address, which Docker Desktop's containers reach.
 */
export async function startRelay(key: string, changes: Changes): Promise<Relay> {
  const traffic: Traffic = {
    calls: 0,
    withFace: 0,
    chats: 0,
    answered: new Map(),
  }
  const path = `/${randomUUID()}/v1`
  const written = new Map<string, string>()
  const changed = (sent: string): string => {
    const { face, markedHistory } = changes
    const reworded =
      face === undefined ? sent : sent.replace(FACE, JSON.stringify(face).slice(1, -1))
    return markedHistory === true ? withMarkers(reworded, written) : reworded
  }
  const headers = { authorization: `Bearer ${key}`, 'content-type': 'application/json' }
  const complete = (body: string): Promise<Response> => {
    traffic.calls += 1
    if (traffic.calls > MAX_CALLS) throw new Error(`The run passed ${MAX_CALLS} model calls.`)
    return fetch(`${OPENROUTER}/chat/completions`, { method: 'POST', headers, body })
  }
  const chat = async (sent: string, response: ServerResponse): Promise<void> => {
    const models = noteRequest(traffic, sent)
    const upstream = await complete(changed(sent))
    const raw = textOf(await answer(upstream, response, models))
    written.set(readMarkers(raw, true).text.trim(), raw)
  }
  const relay = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const route = request.url?.startsWith(path) === true ? request.url.slice(path.length) : ''
    if (request.method === 'GET' && route.startsWith('/models')) {
      await answer(await fetch(`${OPENROUTER}${route}`, { headers }), response)
    } else if (request.method === 'POST' && route === '/chat/completions') {
      await chat(await bodyOf(request), response)
    } else response.writeHead(404).end()
  }
  const server = createServer((request, response) => {
    void (async (): Promise<void> => {
      try {
        await relay(request, response)
      } catch (error) {
        process.stderr.write(`relay: ${String(error)}\n`)
        response.destroy()
      }
    })()
  })
  const port = await listen(server)
  return {
    port,
    path,
    traffic,
    complete,
    close: () => {
      server.closeAllConnections()
      server.close()
    },
  }
}

/** The dev stack that `COMPOSE_PROJECT_NAME` and `HERMES_PORT` name. */
export interface Stack {
  /** Runs `hermes` in the stack's container, and gives what it printed. */
  readonly hermes: (...parameters: readonly string[]) => string
  readonly gateway: Gateway
  readonly sessions: CurrentSessions
  readonly close: () => void
}

async function signIn(origin: string): Promise<string> {
  const response = await fetch(`${origin}/auth/password-login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ provider: 'basic', username: 'dev', password: 'dev' }),
  })
  if (!response.ok) throw new Error(`The sign-in answered ${response.status}.`)
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ')
}

interface Frame {
  readonly id?: number
  readonly result?: unknown
  readonly error?: { readonly message: string; readonly code: number }
  readonly method?: string
  readonly params?: GatewayEvent
}

// What the Webapp's host adds to the page's calls before they reach the gateway
function asTheHost(method: string, params: Record<string, unknown> | undefined): unknown {
  if (method === 'session.create') return { ...params, source: 'gui', request_id: randomUUID() }
  if (method === 'prompt.submit') return { ...params, submission_id: randomUUID() }
  return params
}

// The gateway's JSON-RPC over its WebSocket, as the Webapp's host speaks it
async function connect(url: string): Promise<Gateway & { readonly close: () => void }> {
  const socket = new WebSocket(url)
  const waiting = new Map<number, (frame: Frame) => void>()
  const listeners = new Set<(event: GatewayEvent) => void>()
  let last = 0
  socket.addEventListener('message', ({ data }) => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the gateway's own frames
    const frame = JSON.parse(String(data)) as Frame
    if (frame.id !== undefined) waiting.get(frame.id)?.(frame)
    else if (frame.method === 'event' && frame.params !== undefined) {
      for (const listener of listeners) listener(frame.params)
    }
  })
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve)
    socket.addEventListener('error', reject)
  })
  return {
    request: async <T>(method: string, params?: Record<string, unknown>): Promise<T> => {
      last += 1
      const id = last
      const frame = await new Promise<Frame>((resolve) => {
        waiting.set(id, resolve)
        const sent = asTheHost(method, params)
        socket.send(JSON.stringify({ jsonrpc: '2.0', id, method, params: sent }))
      })
      waiting.delete(id)
      if (frame.error !== undefined) {
        throw Object.assign(new Error(frame.error.message), { code: frame.error.code })
      }
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the caller names the result
      return frame.result as T
    },
    onEvent: (_type: string, listener: (event: GatewayEvent) => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    close: () => {
      socket.close()
    },
  }
}

/**
 * Signs in to the stack as its Webapp does.
 * @param project - The stack's Compose project.
 * @param port - The Webapp's port on this host.
 * @returns The stack.
 */
export async function openStack(project: string, port: string): Promise<Stack> {
  const origin = `http://localhost:${port}`
  const cookie = await signIn(origin)
  const minted = await fetch(`${origin}/api/auth/ws-ticket`, {
    method: 'POST',
    headers: { cookie },
  })
  const ticket = String(record(await minted.json())['ticket'])
  const gateway = await connect(`ws://localhost:${port}/api/ws?ticket=${ticket}`)
  const sessions = createCurrentSessions(async <T>(path: string, options?: object): Promise<T> => {
    const { method = 'GET', body } = record(options)
    const response = await fetch(`${origin}/api/plugins/companions${path}`, {
      method: String(method),
      headers: { cookie, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    if (!response.ok) throw new Error(`The backend answered ${response.status} for ${path}.`)
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the page's code checks it
    return (await response.json()) as T
  })
  return {
    hermes: (...parameters) =>
      execFileSync(
        'docker',
        ['exec', '--user', '10000', `${project}-hermes-1`, 'hermes', ...parameters],
        { encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 },
      ),
    gateway,
    sessions,
    close: gateway.close,
  }
}

/**
 * Has the stack's `default` profile call a model through the relay.
 * @param stack - The stack.
 * @param relay - The relay.
 * @param model - The model's OpenRouter ID.
 */
export function setUp(stack: Stack, relay: Relay, model: string): void {
  stack.hermes(
    'config',
    'set',
    'model.base_url',
    `http://host.docker.internal:${relay.port}${relay.path}`,
  )
  stack.hermes('config', 'set', 'model.default', model)
  // A title is a model call of its own, which no companion shows
  stack.hermes('config', 'set', 'auxiliary.title_generation.enabled', 'false')
}

/**
 * Gives the profile the dev stack's mock model back.
 * @param stack - The stack.
 */
export function restore(stack: Stack): void {
  stack.hermes('config', 'set', 'model.base_url', 'http://honcho-mock:8000/v1')
  stack.hermes('config', 'set', 'model.default', 'mock-model')
  stack.hermes('config', 'set', 'auxiliary.title_generation.enabled', 'true')
}

/**
 * Sends a message as the page does.
 * @param stack - The stack.
 * @param session - The profile's session, made by the page's code.
 * @param text - The message.
 * @returns The session's events of the turn, up to the one that ends it.
 */
export async function turn(
  stack: Stack,
  session: ReturnType<typeof createProfileSession>,
  text: string,
): Promise<readonly GatewayEvent[]> {
  const events: GatewayEvent[] = []
  const { promise: ended, resolve: done } = Promise.withResolvers<void>()
  const unheard = stack.gateway.onEvent('*', (event) => {
    if (!session.owns(event)) return
    events.push(event)
    if (event.type === 'message.complete' || event.type === 'error') done()
    // Nobody is there to allow a command or answer a question
    if (event.type === 'approval.request' || event.type === 'clarify.request') {
      void session.interrupt()
    }
  })
  const late = setTimeout(done, TURN_MS)
  await session.deliver(text, false)
  await ended
  clearTimeout(late)
  unheard()
  return events
}
