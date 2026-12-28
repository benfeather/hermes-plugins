# companions-requests-spike
Worktree: /Users/ben/.t3/worktrees/hermes-plugins/t3-2eb61e1f-c08644f06b7cc47f, branch spike/companions-requests from e8ecf53.
Stack: COMPOSE_PROJECT_NAME=companions-74 HERMES_PORT=19174 HONCHO_PORT=18074 AGENT_BROWSER_NAMESPACE=companions-74
Done: read brief, contract, tickets. Next: install, start stack, read /opt/hermes for the four doors.
Done: stack up; read 1.1.1 source (copy at /tmp/companions-spec/hermes-src). Candidates:
- D1a page's OWN second socket: SDK exports `resolveSiblingWsUrl(route, '/api/ws')` (sdk/index.ts:1834); resume session on it -> attached viewer -> gets request frames and may answer (gateway/session_server_requests.py may_settle).
- D1b `host.getGateway().onRequest` (sdk/index.ts:1416): app's handler registered first and always accepts, so never reached (json-rpc-channel.ts deliverRequest).
- D1c `getGateway().channel.transport.send(frame)`: TS-private internals.
- D2 backend: ctx has no answer method; hook `on_session_prompt` (gateway/session_prompt_hooks.py) + `ctx.emit_to_session` = supported way to HEAR sudo/secret/vault.* (not theme.pick).
- D3 `ctx.register_rpc` supported, but the answer needs gateway.session_server_requests.resolve (internal).
Next: probe plugin plugins/requests-spike (hook + rpc), slow-model phrases, scripts/requests-spike.sh proving each with a made-up value.
