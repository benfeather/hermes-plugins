#!/usr/bin/env bash
# marker-check.sh: plays a reply with a marker for each emotion through the Companions page of a running
# dev stack, and checks that the avatar's face shows each one on its sentence, and that no marker is in
# the subtitle, the transcript or the stored session, nor in the text before a tool call. Run it with
# AGENT_BROWSER_HEADED=1 to watch and hear it. It gives the stack that COMPOSE_PROJECT_NAME names the
# model of slow-model.sh while it runs, and the mock one after. It needs `agent-browser`, `bun`, `docker`
# and `jq`, and finds the stack through HERMES_PORT.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
# shellcheck source-path=SCRIPTDIR source=webapp.sh
source "$here/webapp.sh"

page() { agent-browser eval "Promise.resolve($1).then(JSON.stringify)" | jq --compact-output "fromjson | $2"; }
over() { holds "document.querySelector('.companions').dataset.state === 'idle' &&
  document.querySelector('.companions-transcript li:last-child')?.dataset.role === 'agent'" 60; }

trap 'agent-browser close >/dev/null 2>&1 || true; "$here/slow-model.sh" --stop' EXIT
"$here/slow-model.sh"
open_webapp
agent-browser eval "$(bun build --no-bundle "$here/marker-check.ts"); undefined" >/dev/null
open_companions
pick_profile default
button 'New conversation'

send_message 'show emotions'
check 'the reply ends once it was heard' "$(over)"
sent=$(page 'markerCheck.pieces()' .)
check 'Hermes streamed the markers, split between events' \
  "$(jq '(add | contains("[face:happy]")) and all(.[]; contains("[face:happy]") | not)' <<<"$sent")"
faces=$(page 'markerCheck.faces()' .)
expected='[["Oh good, the build is green again!","happy"],
  ["Every test has passed since this morning.","neutral"],
  ["Sadly, the old server did not make it.","sad"],
  ["Someone unplugged it without asking!","angry"],
  ["Wait, it is running after all?","surprised"],
  ["I knew it all along, of course.","neutral"],
  ["Then we can all take the rest of the day off.","relaxed"]]'
check "each sentence has its emotion on the face: $(page 'markerCheck.weights()' 'map(.face)')" \
  "$(jq --argjson expected "$expected" '. == $expected' <<<"$faces")"
check 'the face is neutral again after the reply' "$(holds "markerCheck.now() === 'neutral'" 3)"
stored=$(page "markerCheck.stored('default')" .)
check "the stored reply has no marker: $stored" \
  "$(jq 'length == 1 and all(.[]; contains("green again") and (contains("[face") | not))' <<<"$stored")"

button 'New conversation'
send_message 'show emotions, then use a tool'
check 'a tool call follows a reply with markers' \
  "$(holds "document.querySelector('.companions-transcript li[data-role=tool]')" 60)"
stored=$(page "markerCheck.stored('default')" .)
check 'the text before the tool call is stored without them' \
  "$(jq 'length >= 1 and (.[0] | contains("green again") and (contains("[face") | not))' <<<"$stored")"
leaks=$(page 'markerCheck.leaks()' .)
check "no marker was ever in the subtitle or the transcript: $leaks" "$([[ $leaks == '[]' ]] && echo true)"
finish
