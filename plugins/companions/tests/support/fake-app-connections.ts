// The apps of the agent's `manage_connections` tool, in front of the stand-in gateway.
import { fakeGateway } from '@hermes-plugins/ui/testing/gateway'
import type { FakeGateway, Payload } from '@hermes-plugins/ui/testing/gateway'

/** The stand-in gateway, whose turns can also wait for the user to connect apps. */
export interface AppConnectionGateway extends FakeGateway {
  /** Asks the user to connect apps, or which ones, with an event. */
  readonly askToConnect: (id: string, request: Payload) => void
  /** Moves an app of the open request on, and says so. An app it does not name says so alone. */
  readonly move: (name: string, to: Payload) => void
  /** Sends the event of an earlier move again, as one that arrives late. */
  readonly repeat: (seq: number) => void
  /** Ends the wait with no answer from the page, which may miss the event that says so. */
  readonly settle: (heard?: boolean) => void
  /** What the page sent of the apps, oldest first, without who sent it. */
  readonly replies: () => readonly unknown[]
}

interface Open {
  readonly id: string
  readonly request: Payload
  readonly frames: Payload[]
}

interface Waits {
  open: Open | undefined
  readonly replies: unknown[]
}

const isPayload = (value: unknown): value is Payload => typeof value === 'object' && value !== null
const rows = (value: unknown): readonly Payload[] =>
  Array.isArray(value) ? value.filter((item) => isPayload(item)) : []

const UNKNOWN_METHOD = -32_601

const moved = (target: Payload, to: Payload): Payload => ({ ...target, ...to })
const askedOf = (target: Payload): Payload => ({
  kind: 'mcp',
  action: 'install',
  state: 'pending',
  ...target,
})

function latest({ frames }: Open): Payload {
  return frames.at(-1) ?? {}
}

function publish(open: Open, gateway: FakeGateway, targets: readonly Payload[]): void {
  const frame = { op_id: open.id, seq: open.frames.length, targets, settled: false }
  open.frames.push(frame)
  gateway.emit('connection.update', frame)
}

function settle(waits: Waits, gateway: FakeGateway, heard = true): void {
  const { open } = waits
  waits.open = undefined
  if (open === undefined || !heard) return
  // Hermes names no `display` here, even of a request that had one
  gateway.emit('connection.update', { ...latest(open), seq: open.frames.length, settled: true })
}

function respond(waits: Waits, gateway: FakeGateway, params: Payload): unknown {
  const { open } = waits
  const isOpen = open !== undefined && open.id === (params['op_id'] ?? open.id)
  if (!isOpen) throw Object.assign(new Error('No open operation with that op_id.'), { code: 4004 })
  const result = isPayload(params['result']) ? params['result'] : {}
  waits.replies.push(params['result'] ?? { again: params['connectors'] })
  const skipped = new Set(
    rows(result['targets'])
      .filter(({ status }) => status === 'skipped')
      .map(({ name }) => name),
  )
  const targets = rows(latest(open)['targets']).map((target) =>
    skipped.has(target['name']) ? moved(target, { state: 'skipped' }) : target,
  )
  if (skipped.size > 0) publish(open, gateway, targets)
  const isOver =
    result['settled_by'] !== undefined ||
    (targets.length > 0 &&
      targets.every(({ state }) => state === 'skipped' || state === 'connected'))
  if (isOver) settle(waits, gateway)
  return { status: 'ok', settled: isOver }
}

/**
 * Creates a gateway with no sessions, whose turns can ask the user to connect apps.
 * @returns The gateway.
 */
export function appConnectionGateway(): AppConnectionGateway {
  const gateway = fakeGateway()
  const waits: Waits = { open: undefined, replies: [] }
  return {
    ...gateway,
    request: async (method, params = {}) => {
      try {
        const answer = await gateway.request(method, params)
        if (method !== 'session.resume' || !isPayload(answer)) return answer
        const { open } = waits
        const pending = open === undefined ? null : { ...open.request, ...latest(open) }
        return { ...answer, pending_connection: pending }
      } catch (error) {
        const isUnknown = error instanceof Error && 'code' in error && error.code === UNKNOWN_METHOD
        if (!isUnknown || !['connection.respond', 'connectors.connect'].includes(method)) {
          throw error
        }
        return respond(waits, gateway, params)
      }
    },
    askToConnect: (id, request) => {
      const targets = rows(request['targets']).map((target) => askedOf(target))
      const first = { ...request, op_id: id, seq: 0, targets }
      waits.open = { id, request, frames: [first] }
      gateway.emit('connection.request', first)
    },
    move: (name, to) => {
      const { open } = waits
      if (open === undefined) throw new Error('Nothing is open.')
      const targets = rows(latest(open)['targets']).map((target) =>
        target['name'] === name ? moved(target, to) : target,
      )
      publish(open, gateway, targets)
    },
    repeat: (seq) => {
      gateway.emit('connection.update', waits.open?.frames[seq])
    },
    settle: (heard) => {
      settle(waits, gateway, heard)
    },
    replies: () => waits.replies,
  }
}
