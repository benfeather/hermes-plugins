#!/usr/bin/env bash
# clarify-check.sh: checks on a running dev stack that a question of the agent's waits for its answer on
# the Companions page: one with choices, an open one, one that takes several choices, a set, one asked
# alone, one that is skipped, one that Hermes stops waiting for, and one still open when the page is
# loaded again. It gives the stack that COMPOSE_PROJECT_NAME names the model of slow-model.sh, and for
# one question a short wait, and takes both back after. It needs `agent-browser`, `bun`, `docker` and
# `jq`, and finds the stack through HERMES_PORT.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
# shellcheck source-path=SCRIPTDIR source=webapp.sh
source "$here/webapp.sh"

hermes=$(docker compose -f "$here/../../../dev-stack/compose.yaml" ps --quiet hermes)
wait_for_answers() {
  docker exec --user 10000 "$hermes" hermes config set agent.clarify_timeout "$1" >/dev/null
}

popup="document.querySelector('.companions-question[role=dialog]')"
text_box="document.querySelector('.companions-text-box textarea')"
thinking="document.querySelector('.companions').dataset.state === 'thinking'"
waiting="document.querySelector('.companions-text-box [role=status]').textContent ===
  'The agent is waiting for your answer'"
replied="document.querySelector('.companions-transcript li:last-child')
  ?.textContent.match(/slow reply/g)?.length === 6"
asks() { echo "$popup?.querySelector('h2').textContent === '$1'"; }

load_page_half() {
  agent-browser eval "$(bun build --no-bundle "$here/chat-check.ts"); undefined" >/dev/null
}

profile=default
# What the model was told of the last answers, as a jq filter reads it
told() {
  agent-browser eval "chatCheck.results('$profile').then((all) => all.at(-1) ?? '{}')" |
    jq --raw-output --compact-output "fromjson | $1"
}
# A question that never shows leaves the rest of its part nothing to press, and stops the check
ask() {
  send_message "$1"
  local asked
  asked=$(holds "$(asks "$2")")
  check "\"$1\" shows its question" "$asked"
  [[ $asked == true ]] || finish
}
answer_with_words() {
  agent-browser fill '.companions-question textarea' "$1" >/dev/null
  agent-browser press Enter >/dev/null
}
ends_told() {
  check "$1: the popup closes, and the reply follows" "$(holds "!$popup && $replied" 40)"
  local answers
  answers=$(told '[.responses[].user_response]')
  check "$1: the agent is told $2 (it was told $answers)" "$([[ $answers == "$2" ]] && echo true)"
}

"$here/slow-model.sh"
trap 'agent-browser close >/dev/null 2>&1 || true; wait_for_answers 90; "$here/slow-model.sh" --stop' EXIT

open_webapp
load_page_half
open_companions
button 'New conversation'
agent-browser wait --text 'Nothing said yet.' >/dev/null

ask 'let me choose' 'Which colour?'
check 'the avatar is thinking, and the text box waits for the user' "$(holds "$thinking && $waiting" 5)"
check 'the popup has the focus' "$(holds "document.activeElement === $popup" 2)"
if [[ -n ${SCREENSHOT-} ]]; then agent-browser screenshot "$SCREENSHOT-choice.png" >/dev/null; fi
agent-browser press Escape >/dev/null
check 'Escape does not close it' "$(holds "$popup" 2)"
button Green
check 'an answer closes it, and gives the focus back to the text box' \
  "$(holds "!$popup && document.activeElement === $text_box" 5)"
ends_told 'a choice' '["Green"]'

ask 'let me pick several' 'Which fruit?'
agent-browser find role checkbox click --name Apple >/dev/null
agent-browser find role checkbox click --name Plum >/dev/null
if [[ -n ${SCREENSHOT-} ]]; then agent-browser screenshot "$SCREENSHOT-several.png" >/dev/null; fi
button Answer
ends_told 'several choices' '[["Apple","Plum"]]'

ask 'ask me a set' 'Which colour?'
check 'it says which of the set it is' "$(holds "$popup.textContent.includes('question 1 of 3')" 2)"
button Blue
check 'the next question of the set follows' "$(holds "$(asks 'Which fruit?')" 5)"
agent-browser reload >/dev/null
until_shows 'button "Companions"'
load_page_half
open_companions
check 'after the page is loaded again, the question still open shows, and the avatar is thinking' \
  "$(holds "$(asks 'Which fruit?') && $thinking")"
button Skip
check 'a skipped question gives way to the next' "$(holds "$(asks 'What is it called?')" 5)"
answer_with_words 'Biscuit'
ends_told 'a set, one of it skipped' '["Blue",null,"Biscuit"]'

wait_for_answers 6
ask 'let me name it' 'What is it called?'
check 'Hermes gives up on it: the popup leaves by itself, and the reply follows' \
  "$(holds "!$popup && $replied" 40)"
outcome=$(told .outcome)
check "the agent is told that nobody answered (it was told $outcome)" \
  "$([[ $outcome == timed_out ]] && echo true)"
wait_for_answers 90

# A client that does not ask for sets, such as another one in the same session, has each asked alone
agent-browser eval "(() => {
  const send = WebSocket.prototype.send
  WebSocket.prototype.send = function (frame) {
    send.call(this, String(frame).replace(/,\"clarify_batch\":true|\"clarify_batch\":true,/, ''))
  }
})()" >/dev/null
ask 'ask me a set, one at a time' 'Which colour?'
check 'a question asked alone says how long Hermes waits' \
  "$(holds "/waits another 1:[0-9]{2}/.test($popup.querySelector('[role=timer]')?.textContent)" 5)"
button Skip
check 'the next one follows' "$(holds "$(asks 'Which fruit?')" 5)"
agent-browser find role checkbox click --name Pear >/dev/null
button Answer
check 'and the last' "$(holds "$(asks 'What is it called?')" 5)"
answer_with_words 'Crumb'
ends_told 'questions asked alone' '[null,["Pear"],"Crumb"]'

ask 'ask me a set, and be left' 'Which colour?'
old=$(agent-browser eval "chatCheck.current('default')" | jq --raw-output .)
check 'Hermes waits for the answer' \
  "$(agent-browser eval "chatCheck.left('default', '$old').then((left) => left.waiting > 0)")"
button 'New conversation'
check 'a new conversation takes the question away' "$(holds "!$popup && chatCheck.said() === 'Nothing said yet.'" 5)"
withdrawn=false
for _ in {1..25}; do
  withdrawn=$(agent-browser eval "chatCheck.left('default', '$old').then((left) => left.running === false && left.waiting === 0)")
  if [[ $withdrawn == true ]]; then break; fi
  sleep 0.2
done
check 'and Hermes no longer waits for its answer' "$withdrawn"

pick_profile coder
profile=coder
button 'New conversation'
agent-browser wait --text 'Nothing said yet.' >/dev/null
ask 'let me name it' 'What is it called?'
answer_with_words 'Digestive'
ends_told "another profile's question" '["Digestive"]'

finish
