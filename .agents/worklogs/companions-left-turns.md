# companions-left-turns (#78, #62)

Worktree `/Users/ben/.t3/worktrees/hermes-plugins/t3-1786e74e-cb9c98b250a521ea`, branch `fix/companions-left-turns`, base `787a76d`. Stack: `COMPOSE_PROJECT_NAME=companions-78 HERMES_PORT=19178 HONCHO_PORT=18078`. Export `AGENT_BROWSER_ARGS=--mute-audio` for every check. Do not run `mic-check.sh` before `fix/companions-mute-checks` is merged into `feat/companions` and here.

## Checkpoint 1: #78 done

Done: New conversation interrupts the page's own turn before it leaves, and stays when Hermes refuses. Unit tests in `tests/conversation.test.ts`; `approval-check.sh` and `turn-check.sh` seen red on the old bundle, green on the new one.

- The page sends its own `submission_id` (`src/own-turns.ts`). `message.start` names it (`user_submission_id`), and so does `session.resume` (`pending[].input_id` of the `started` row), so a reopened page knows its own turn and leaves the normal chat's alone.
- The server built into the Webapp refuses that key with code 4000 (`tui_gateway/contracts/registry.py`, `validate_params`), before it runs anything: the message is then sent without it.
- A turn that is only queued cannot be interrupted, so `startNew` waits for its start.
- `turn-check.sh` first waited for `talking`, which on a loaded machine comes after a short reply has ended. The slow model now has a long reply, "at length".

## Checkpoint 2: #62 done

Done: the page says that the connection was lost, goes idle, and reads the session again once the connection is back. `src/connection.ts` watches it; unit tests in `tests/lost-connection.test.ts`; `connection-check.sh` seen red on the bundle of checkpoint 1 (5 claims failed), green on the new one (9 claims, 90 s).

Relied on, in `/opt/hermes` 1.1.1:

- `host.state.gateway` (`apps/desktop/src/sdk/index.ts:541`), a readonly nanostores atom of `$gatewayState` (`apps/desktop/src/store/session.ts:987`): `idle`, `connecting`, `open`, `closed`, `error` (`apps/shared/src/json-rpc-gateway.ts:19`). The Webapp's own composer reads the same atom (`apps/desktop/src/app/chat/composer/hooks/use-composer-connection.ts:63`).
- `session.replay_gap`, which the Webapp's client emits when Hermes cannot repeat the events of a drop (`json-rpc-gateway.ts`, `applyReplayEpochs`). Covered by a unit test only.

Decisions:

- A drop counts as lost after `LOST_AFTER_MS` (2 s), or at once when a call fails for it. The Webapp mends a short one in about 0.3 s and replays its events.
- `idle` and `connecting` before the first open are not a loss.
- New conversation is refused while the connection is down, since nobody can stop the turn then.
- `Gateway` in `src/session.ts` stays as it was, since `scripts/marker-rates-stack.ts` builds one: `WatchedGateway` adds the state.

Outside the first owned files, with the orchestrator's yes, add-only: `packages/ui/src/plugin-sdk.d.ts`, `packages/ui/tests/support/gateway.ts`, `packages/ui/tests/support/plugin-sdk.tsx`.

## Checkpoint 3: `origin/main` (`e8ecf53`) merged, all done

- New conversation withdraws a waiting question too. The claim in `clarify-check.sh` was seen red on the bundle of `main`, green on this one.
- Green on the merged code: `clarify` (33 claims), `chat` (23), `turn` (16), `approval` (19), `connection` (9), `mic` (19).

Next: nothing. The stack is down.
