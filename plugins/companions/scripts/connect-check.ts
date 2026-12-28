// The page's half of connect-check.sh: hears the requests to connect apps, and answers one as another
// window of the user's would, on the Webapp's own socket.
interface Asked {
  readonly socket: WebSocket
  /** What OPENED matched: the whole, the session's ID and the request's. */
  readonly found: RegExpExecArray
}

let asked: Asked | undefined

const OPENED = /"type":"connection\.request","session_id":"([^"]+)","payload":\{"op_id":"([^"]+)"/u

const followed = new WeakSet<WebSocket>()
const hear = (socket: WebSocket, data: unknown): void => {
  const found = OPENED.exec(String(data))
  if (found !== null) asked = { socket, found }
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
    const { socket, found } = asked
    const [, sessionId, opId] = found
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
