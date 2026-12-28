// Loaded into the Webapp's page by requests-spike.sh: each door to a request the gateway sends, reached
// with what the plugin SDK gives a page.
window.spike = (() => {
  const { host, resolveSiblingWsUrl } = window.__HERMES_PLUGIN_SDK__
  const seen = { events: [], onRequest: [], frames: [], hook: [] }
  let sessionId
  let started = 0
  let took = 0
  host.onEvent('*', (event) => {
    if (event.type === 'message.start' || event.type === 'tool.start') sessionId = event.session_id
    if (event.type === 'tool.start') started = performance.now()
    if (event.type === 'tool.complete') took = performance.now() - started
    seen.events.push(event.type)
    if (event.type.startsWith('plugin.requests-spike.')) seen.hook.push({ type: event.type, ...event.payload })
  })
  // Door 1b: the live gateway client, whose handlers are tried in the order they were added
  host.getGateway().onRequest((request) => {
    seen.onRequest.push(request.method)
    return false
  })
  const open = async (method) => {
    const resumed = await host.request('session.resume', { session_id: sessionId, omit_messages: true })
    return (resumed.open_requests ?? []).find((request) => request.method === method)
  }
  // Door 1a: a socket of the page's own, which joins the session as one more viewer
  let socket
  const call = (id, method, params) => socket.send(JSON.stringify({ jsonrpc: '2.0', id, method, params }))
  const join = async (profile) => {
    const url = await resolveSiblingWsUrl({ profile }, '/api/ws')
    socket = new WebSocket(url)
    return new Promise((resolve, reject) => {
      socket.onclose = ({ code, reason }) => reject(new Error(`closed ${code} ${reason}`))
      socket.onmessage = async ({ data }) => {
        const frame = JSON.parse(typeof data === 'string' ? data : await new Response(data).text())
        if (frame.params?.type === 'gateway.ready') {
          call('caps', 'client.capabilities', { server_requests: true })
          call('join', 'session.resume', { session_id: sessionId, profile, omit_messages: true })
        }
        if (frame.id === 'join') {
          if (frame.error) reject(new Error(JSON.stringify(frame.error)))
          else resolve((frame.result.open_requests ?? []).map((request) => request.method))
        }
        if (frame.id !== undefined && frame.method) seen.frames.push({ id: frame.id, method: frame.method })
      }
    })
  }
  const respondOnOwn = (id, result) => socket.send(JSON.stringify({ jsonrpc: '2.0', id, result }))
  const respondOnApps = (id, result) =>
    host.getGateway().channel.transport.send(JSON.stringify({ jsonrpc: '2.0', id, result }))
  const respondByRpc = (id, value) =>
    host.request('plugin.requests-spike.answer', { session_id: sessionId, request_id: id, value })
  return { took: () => took, seen, open, join, respondOnOwn, respondOnApps, respondByRpc, session: () => sessionId, leave: () => socket.close() }
})()
