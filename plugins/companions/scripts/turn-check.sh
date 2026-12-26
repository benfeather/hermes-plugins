#!/usr/bin/env bash
# turn-check.sh: checks on a running dev stack how the Companions page follows a turn: its states, a tool
# call's name, the text box's thinking indicator, an interrupted reply, a failed one, and one still
# running as the page opens. It gives the stack that COMPOSE_PROJECT_NAME names the model of
# slow-model.sh while it runs, and the mock one after. It needs `agent-browser`, `bun`, `docker` and
# `jq`, and finds the stack through HERMES_PORT.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
# shellcheck source-path=SCRIPTDIR source=webapp.sh
source "$here/webapp.sh"

page() { agent-browser eval "JSON.stringify($1)" | jq --raw-output fromjson; }
state_is() { echo "document.querySelector('.companions').dataset.state === '$1'"; }
last_is() { echo "document.querySelector('.companions-transcript li:last-child')?.dataset.role === '$1'"; }
# The text box's indicator: its dots, and the words a screen reader is told
thinking="document.querySelector('.companions-text-box .companions-thinking-dots') !== null &&
  document.querySelector('.companions-text-box [role=status]').textContent === 'The agent is thinking'"
moving="document.querySelector('.companions-thinking').getAnimations({ subtree: true }).length"
start_over() {
  button 'New conversation'
  agent-browser wait --text 'Nothing said yet.' >/dev/null
  agent-browser eval 'chatCheck.watch(); undefined' >/dev/null
}

"$here/slow-model.sh"
trap 'agent-browser close >/dev/null 2>&1 || true; "$here/slow-model.sh" --stop' EXIT

open_webapp
agent-browser eval "$(bun build --no-bundle "$here/chat-check.ts"); undefined" >/dev/null
open_companions

start_over
send_message 'please use a tool'
check 'a running tool shows its name, and the avatar thinks' \
  "$(holds "chatCheck.said().includes('terminal (running)') && $(state_is thinking)")"
check 'the text box shows it is thinking while the tool runs' \
  "$(holds "chatCheck.said().includes('terminal (running)') && $thinking")"
check 'its dots move' "$(holds "$moving === 3" 2)"
agent-browser set media light reduced-motion >/dev/null
check 'and stay still for a user who prefers reduced motion' "$(holds "$thinking && $moving === 0" 2)"
agent-browser set media light >/dev/null
check 'the reply follows the tool' "$(holds "$(last_is agent) && $(state_is idle)" 40)"
check 'and the indicator is gone once the turn ends' \
  "$(holds "!document.querySelector('.companions-thinking-dots')" 2)"
states=$(page 'chatCheck.states()' | jq --compact-output .)
check "the states followed the turn: $states" "$([[ $states == \
  '["listening","thinking","talking","thinking","talking","idle"]' ]] && echo true)"

start_over
send_message 'first'
agent-browser wait --fn "$(last_is agent)" >/dev/null
send_message 'second'
check 'a message sent during a reply is answered in its own turn' \
  "$(holds "$(last_is agent) && document.querySelectorAll('.companions-transcript li').length === 4")"
check 'and that turn ends' "$(holds "$(state_is idle)")"
# The page drops the rest of an interrupted reply, so only the stored one tells that it stopped
check 'Hermes stored the first reply cut short' \
  "$(agent-browser eval "chatCheck.answers('default').then(([first, second]) => first < second / 2)")"

send_message 'third'
agent-browser wait --fn "$(last_is agent) && $(state_is talking)" >/dev/null
button Chats
open_companions
check 'a page opened during a reply shows the question and follows it' \
  "$(holds "chatCheck.said().includes('third') && $(state_is talking)")"
check 'and ends with the whole reply' "$(holds "$(state_is idle) &&
  document.querySelector('.companions-transcript li:last-child').textContent.startsWith('This is')")"

send_message 'fail now'
check 'a failed turn says why, and the avatar is idle' "$(holds "$(state_is idle) &&
  document.querySelector('.companions [role=alert]')?.textContent.includes('The slow model failed.')")"

finish
