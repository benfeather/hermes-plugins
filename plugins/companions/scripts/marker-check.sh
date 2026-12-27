#!/usr/bin/env bash
# marker-check.sh: plays a reply with a marker for each emotion through the Companions page of a running
# dev stack, and checks that the avatar's face shows each one on its sentence. It plays another with
# gesture markers, and checks that the avatar nods on the one sentence and shakes its head on the next.
# No marker may be in the subtitle, the transcript or the stored session, nor in the text before a tool
# call, while each request to the model has its earlier replies with theirs, the same ones each time. A
# chat outside the page keeps and sends the markers as they were written. It also adds a gesture `wave`
# to the `default` profile, in place of one it has, checks that the next conversation's system prompt
# lists it, and deletes it. Run it with AGENT_BROWSER_HEADED=1 to watch and hear it. It gives the stack
# that COMPOSE_PROJECT_NAME names the model of slow-model.sh while it runs, and the mock one after. It
# needs `agent-browser`, `bun`, `docker` and `jq`, and finds the stack through HERMES_PORT.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
# shellcheck source-path=SCRIPTDIR source=webapp.sh
source "$here/webapp.sh"

page() { agent-browser eval "Promise.resolve($1).then(JSON.stringify)" | jq --compact-output "fromjson | $2"; }
delete_wave() {
  page "fetch('/api/plugins/companions/clips/default').then((r) => r.json()).then((clips) => Promise.all(
    clips.filter(({gesture}) => gesture === 'wave').map(({id}) =>
      fetch('/api/plugins/companions/clips/default/' + id, {method: 'DELETE'}))))" length >/dev/null
}
# The gestures that the system prompt of the current session of `default` lists, once it is stored
offered() {
  local session prompt=
  session=$(page "fetch('/api/plugins/companions/current-sessions/default').then((r) => r.json())" .session_id |
    jq --raw-output .)
  for _ in {1..10}; do
    prompt=$(docker compose --file "$here/../../../dev-stack/compose.yaml" exec -T --user 10000 hermes \
      hermes sessions export --session-id "$session" - | jq --raw-output '.system_prompt // empty')
    if [[ -n $prompt ]]; then break; fi
    sleep 0.5
  done
  grep --only-matching '\[gesture:[a-z0-9-]*\]' <<<"$prompt" | sort --unique | tr '\n' ' '
}
# What the assistant said in each request the model had, the oldest first, in the latest conversation that
# starts with those words. Hermes also has the model work on earlier ones in the background
asked() {
  docker exec "${COMPOSE_PROJECT_NAME:-hermes-plugins-dev}-slow-model" python3 -c \
    'import urllib.request as r; print(r.urlopen("http://localhost:8000/asked").read().decode())' |
    jq --compact-output --arg start "$1" '[.asked[] |
      select([.[] | select(.role == "user")][0].content | tostring | startswith($start)) |
      map(select(.role == "assistant").content)] | .[rindex([[]]) // 0:]'
}
over() { holds "document.querySelector('.companions').dataset.state === 'idle' &&
  document.querySelector('.companions-transcript li:last-child')?.dataset.role === 'agent'" 60; }

trap 'agent-browser close >/dev/null 2>&1 || true; "$here/slow-model.sh" --stop' EXIT
"$here/slow-model.sh"
open_webapp
agent-browser eval "$(bun build --no-bundle "$here/marker-check.ts"); undefined" >/dev/null
open_companions
delete_wave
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

button 'New conversation'
agent-browser eval 'performance.setResourceTimingBufferSize(5000); performance.clearResourceTimings()' >/dev/null
send_message 'make gestures'
check 'the reply with gestures ends once it was heard' "$(over)"
moves=$(page 'markerCheck.moves()' '[.[] | select(.line | test("^(Let me tell|Yes, the|No, the old|We can all)"))]')
jq --compact-output '.[]' <<<"$moves"
# The nod is no larger than what the talking clip does with the head, but it leans the chest further
check 'the avatar nods on the marked sentence' "$(jq 'length == 4 and .[1].lean > 1.4 * .[0].lean and
  .[1].nod > 3 * .[1].shake' <<<"$moves")"
check 'and shakes its head on the next' "$(jq '.[2].lean > 1.4 * .[0].lean and
  .[2].shake > 5 * .[0].shake' <<<"$moves")"
check 'and neither on the others' "$(jq '.[3].lean < 1.2 * .[0].lean and .[3].shake < 0.1' <<<"$moves")"
check 'without a jump' "$(jq '(.[2].lean - .[0].lean) as $rise | all(.[]; .step < $rise / 2)' <<<"$moves")"
check 'each gesture plays once' \
  "$(page "[markerCheck.plays('yes'), markerCheck.plays('no')]" '. == [1, 1]')"
stored=$(page "markerCheck.stored('default')" .)
check "the stored reply has no gesture marker: $stored" \
  "$(jq 'length == 1 and all(.[]; contains("very early") and (contains("[") | not))' <<<"$stored")"
before=$(offered)
check "the prompt lists the default gestures: $before" "$([[ $before == '[gesture:nod] [gesture:shake-head] ' ]] && echo true)"

send_message 'show emotions, then use a tool'
check 'a second reply calls a tool' \
  "$(holds "document.querySelector('.companions-transcript li[data-role=tool]')" 60)"
check 'and ends' "$(over)"
send_message 'hello'
check 'a third message is answered' "$(holds "document.querySelectorAll(
  '.companions-transcript li[data-role=agent]').length >= 4" 60)"
asked=$(asked 'make gestures')
check "the model is sent both replies with their markers: $(jq --compact-output '.[-1] | map(.[:40])' <<<"$asked")" \
  "$(jq '.[-1] | length == 3 and (.[0] | contains(" [gesture:nod] Yes")) and
    (.[0] | contains("[gesture:backflip] We can")) and
    (.[1] | startswith("[face:happy] Oh good") and contains("[face:smug] I knew"))' <<<"$asked")"
check 'and the same history in every request' "$(jq 'length == 4 and
  (.[-1] as $last | all(.[]; . == $last[:length]))' <<<"$asked")"
stored=$(page "markerCheck.stored('default')" .)
check 'the stored session has none of them' \
  "$(jq 'length >= 3 and all(.[]; tostring | test("\\[(face|gesture):") | not)' <<<"$stored")"

chat() { docker compose --file "$here/../../../dev-stack/compose.yaml" exec -T --user 10000 hermes \
  hermes chat --quiet "$@" </dev/null >/dev/null 2>&1; }
chat --query 'show emotions'
chat --resume latest --query 'hello'
check 'a chat outside the page is sent its markers as they were stored' \
  "$(asked 'show emotions' | jq '.[-1] | length == 1 and (.[0] | startswith("[face:happy] Oh good"))')"

button 'Companion settings'
agent-browser wait --fn "document.querySelector('.companions-new-clip input[type=file]')" >/dev/null
agent-browser fill '.companions-new-clip input:not([type=file])' wave >/dev/null
agent-browser upload 'input[aria-label="Upload clip"]' \
  "$(realpath "$here/../dashboard/defaults/clips/talking.vrma")" >/dev/null
check 'the settings list a new gesture' "$(holds "document.querySelector('.companions-settings li[aria-label=wave]')")"
button 'New conversation'
send_message 'hello'
check 'the next conversation is answered' "$(holds "document.querySelector(
  '.companions-transcript li:last-child')?.dataset.role === 'agent'")"
after=$(offered)
check "and its prompt lists it: $after" "$([[ $after == "${before}[gesture:wave] " ]] && echo true)"
delete_wave

leaks=$(page 'markerCheck.leaks()' .)
check "no marker was ever in the subtitle or the transcript: $leaks" "$([[ $leaks == '[]' ]] && echo true)"
finish
