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
Done: proof run with plugins/companions/scripts/requests-spike.sh and `requests-spike.sh more`, all claims ok, made-up values only.
- D1a own socket: sudo, secret, theme.pick, skip and profile coder all answered. A silent extra viewer makes theme.apply wait 15 s (20 ms without it): it must answer -32601 to every method it does not handle.
- D1b onRequest: heard nothing. D1c app's socket through the private `channel`: works, internals.
- D3 register_rpc + internal resolve: works, internals. D4 navigate: Hermes' sudo dialog and theme card show and the dialog answers.
- Hook on_session_prompt + emit_to_session reaches the page. theme.pick is not in PERSON_METHODS.
- No value found under /opt/data or /tmp but SPIKE_TOKEN in .env, where Hermes stores it.
- A page cannot apply a theme pick itself: persistAccent and applyAppearance are not in the SDK.
Not checked: vault.* by a real turn, dashboard.sessions=legacy, the separate-process relay (this stack serves the Webapp from the gateway process), the Electron app, the repo gate.
Next: nothing; report.
