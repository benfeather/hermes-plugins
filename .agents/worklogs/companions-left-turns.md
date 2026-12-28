# companions-left-turns (#78, #62)

Worktree `/Users/ben/.t3/worktrees/hermes-plugins/t3-1786e74e-cb9c98b250a521ea`, branch `fix/companions-left-turns`, base `787a76d`. Stack: `COMPOSE_PROJECT_NAME=companions-78 HERMES_PORT=19178 HONCHO_PORT=18078`. Export `AGENT_BROWSER_ARGS=--mute-audio` for every check. Do not run `mic-check.sh` before `fix/companions-mute-checks` is merged into `feat/companions` and here.

## Checkpoint 1: #78 done

Done: New conversation interrupts the page's own turn before it leaves, and stays when Hermes refuses. Unit tests in `tests/conversation.test.ts`; `approval-check.sh` and `turn-check.sh` seen red on the old bundle, green on the new one.

- The page sends its own `submission_id` (`src/own-turns.ts`). `message.start` names it (`user_submission_id`), and so does `session.resume` (`pending[].input_id` of the `started` row), so a reopened page knows its own turn and leaves the normal chat's alone.
- The server built into the Webapp refuses that key with code 4000 (`tui_gateway/contracts/registry.py`, `validate_params`), before it runs anything: the message is then sent without it.
- A turn that is only queued cannot be interrupted, so `startNew` waits for its start.
- `turn-check.sh` first waited for `talking`, which on a loaded machine comes after a short reply has ended. The slow model now has a long reply, "at length".

## #62: reproduced, not fixed

Container stopped mid-reply: the page stays `thinking`, also after Hermes is back. Socket dropped alone (`host.getGateway().invalidate()`): the Webapp reconnects in 0.3 s and replays, so nothing is lost.

What the page can rely on, in `/opt/hermes` 1.1.1: `host.state.gateway` (`apps/desktop/src/sdk/index.ts:541`), a readonly nanostores atom of `$gatewayState` (`apps/desktop/src/store/session.ts:987`): `idle`, `connecting`, `open`, `closed`, `error` (`apps/shared/src/json-rpc-gateway.ts:19`). The Webapp's own composer reads the same atom (`apps/desktop/src/app/chat/composer/hooks/use-composer-connection.ts`).

Plan: on `closed` or `error`, wait 2 s (a brief drop heals by itself), then silence, go idle and say so. On `open` after that, resume the session. Also resume on `session.replay_gap`.

Next: needs `packages/ui` (outside the owned files): asked the orchestrator.
