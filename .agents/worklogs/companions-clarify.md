# companions-clarify (#73)

Worktree: /Users/ben/.t3/worktrees/hermes-plugins/t3-bd50632f-ef90b7443c4f4425, branch `feat/companions-clarify`, base `787a76d`.

Done: parsing, view state, popup, session answers, `clarify-check.sh` (29 claims green; red on the old bundle). Next: look at the popup, docs lines, regression checks (chat, turn, approval), gate. Tried and failed: running tests, lint and typecheck at once under load, which trips the 1 s test limit.

- Every page turn gets the set channel, one question included: the Webapp's client adds `clarify_batch` to `prompt.submit` (`apps/desktop/src/api/client.ts:903`).
- The page learns of a set from `tool.start` of `clarify`, then reads `open_requests` of `session.resume`. The set's frame came 2 ms after `tool.start`, so a read can come too early: any later gateway event reads again until it is found.
- Hermes gives no deadline for a set (`gateway/session_clarify_batch.py:29`), so only a question asked alone shows the time left.
