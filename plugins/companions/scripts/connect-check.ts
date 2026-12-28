// The page's half of connect-check.sh: hears the requests to connect apps, and answers one as another
// window of the user's would, on the Webapp's own socket.
interface Asked {
  readonly socket: WebSocket
  readonly sessionId: unknown
  readonly opId: unknown
}

let asked: Asked | undefined

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null

const followed = new WeakSet<WebSocket>()
const hear = (socket: WebSocket, data: unknown): void => {
  const frame: unknown = typeof data === 'string' ? JSON.parse(data) : undefined
  const params = isRecord(frame) ? frame['params'] : undefined
  if (!isRecord(params) || params['type'] !== 'connection.request') return
  const { session_id: sessionId, payload } = params
  if (isRecord(payload)) asked = { socket, sessionId, opId: payload['op_id'] }
}

const send = Reflect.get(WebSocket.prototype, 'send')
WebSocket.prototype.send = function sendAndFollow(this: WebSocket, data): void {
  if (!followed.has(this)) {
    followed.add(this)
    this.addEventListener('message', (event: MessageEvent<unknown>) => {
      hear(this, event.data)
    })
  }
  send.call(this, data)
}

const connectCheck = {
  /** Ends the last wait that opened. */
  endElsewhere: (): void => {
    if (asked === undefined) throw new Error('No app was asked for.')
    const { socket, sessionId, opId } = asked
    const params = {
      op_id: opId,
      owner: { type: 'session', session_id: sessionId },
      result: { settled_by: 'continue' },
    }
    const call = { jsonrpc: '2.0', id: 'connect-check', method: 'connection.respond', params }
    send.call(socket, JSON.stringify(call))
  },
}
Object.assign(window, { connectCheck })
