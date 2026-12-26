#!/usr/bin/env bash
# speech-check.sh: checks on a running dev stack that the companion says its reply in order without its
# code, tables and marks, that the avatar talks and moves its mouth only while it is heard, that another
# message cuts it off within a frame, and that a voice that fails says so and leaves the reply as text.
# It gives the stack that COMPOSE_PROJECT_NAME names the model of slow-model.sh while it runs, and the
# mock one after. It needs `agent-browser`, `bun`, `docker` and `jq`, and finds the stack through
# HERMES_PORT.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
# shellcheck source-path=SCRIPTDIR source=webapp.sh
source "$here/webapp.sh"

page() { agent-browser eval "JSON.stringify($1)" | jq --compact-output "fromjson | $2"; }
hermes=$(docker compose -f "$here/../../../dev-stack/compose.yaml" ps --quiet hermes)
use_voice() { docker exec --user 10000 "$hermes" hermes config set tts.provider "$1" >/dev/null; }
over() { holds "document.querySelector('.companions').dataset.state === 'idle' &&
  document.querySelector('.companions-transcript li:last-child')?.dataset.role === 'agent'" 40; }

trap 'agent-browser close >/dev/null 2>&1 || true; use_voice edge & "$here/slow-model.sh" --stop; wait' EXIT
"$here/slow-model.sh"
open_webapp
agent-browser eval "$(bun build --no-bundle "$here/speech-check.ts"); undefined" >/dev/null
open_companions
button 'New conversation'

send_message 'use markdown'
check 'the reply ends once it was heard' "$(over)"
said=$(page 'speechCheck.lines()' .)
check "each sentence is said once, in order, and no code, table or mark: $said" "$([[ $said == \
'["Here is the first part of the reply.","The second part is an item of a list.","And this one is the last."]' ]] && echo true)"
wrong=$(page 'speechCheck.mismatches()' .)
check "the avatar talks only while it is heard: $wrong" "$([[ $wrong == '[]' ]] && echo true)"
sleep 0.5
mouth=$(page 'speechCheck.mouth()' .)
check "the mouth opens with the sound and is closed in silence: $mouth" \
  "$(jq '.loud > 0.2 and .loud > 4 * .quiet and .now < 0.01' <<<"$mouth")"

send_message 'first'
agent-browser wait --fn 'speechCheck.playing()' >/dev/null
send_message 'second'
silenced=$(page 'speechCheck.silenced()' .)
check "another message cuts the speech off within a frame: $silenced ms" "$(jq '. != null and . <= 17' <<<"$silenced")"
check 'and is answered aloud' "$(holds 'speechCheck.times().firstAudio !== null')"
first=$(page 'speechCheck.times()' .firstAudio)
# The slow model takes most of a second to write a sentence, so a sooner sound is from the first reply
check "with nothing more of the first reply: $first ms" "$(jq '. > 800' <<<"$first")"

# A provider with no key
use_voice elevenlabs
button 'New conversation'
send_message 'use markdown'
check 'a voice that fails says why' "$(holds "document.querySelector('.companions [role=alert]')")"
agent-browser get text '.companions [role=alert]'
check 'and the reply still shows as text' "$(holds "document.querySelector(
  '.companions-transcript li:last-child').textContent.includes('this one is the last') &&
  document.querySelector('.companions-subtitle').textContent.includes('this one is the last')")"
finish
