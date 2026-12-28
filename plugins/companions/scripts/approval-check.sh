#!/usr/bin/env bash
# approval-check.sh: checks on a running dev stack that a tool call which needs the user's permission
# waits for the popup on the Companions page, runs once it is allowed, does not once it is denied, and
# is asked about again when the page reopens. The tool only echoes a word. It gives the stack that
# COMPOSE_PROJECT_NAME names the model of slow-model.sh while it runs, and the mock one after. It needs
# `agent-browser`, `bun`, `docker` and `jq`, and finds the stack through HERMES_PORT.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
# shellcheck source-path=SCRIPTDIR source=webapp.sh
source "$here/webapp.sh"

popup="document.querySelector('.companions-approval[role=dialog]')"
text_box="document.querySelector('.companions-text-box textarea')"
state_is() { echo "document.querySelector('.companions').dataset.state === '$1'"; }
waiting="document.querySelector('.companions-text-box [role=status]').textContent ===
  'The agent is waiting for your answer'"
replied="document.querySelector('.companions-transcript li:last-child')
  ?.textContent.match(/slow reply/g)?.length === 6"
# What the last tool call gave back, as Hermes stored it for the model
result() { agent-browser eval "chatCheck.results('default').then((all) => all.at(-1) ?? '')"; }

ask() {
  send_message "$1"
  local asked
  asked=$(holds "$popup?.textContent.includes('terminal') && $popup.textContent.includes('echo ran-')")
  check "\"$1\" shows a popup that names the tool and its command" "$asked"
  [[ $asked == true ]] || finish
}

"$here/slow-model.sh"
trap 'agent-browser close >/dev/null 2>&1 || true; "$here/slow-model.sh" --stop' EXIT

open_webapp
agent-browser eval "$(bun build --no-bundle "$here/chat-check.ts"); undefined" >/dev/null
open_companions
button 'New conversation'
agent-browser wait --text 'Nothing said yet.' >/dev/null

ask 'ask me first'
check 'the avatar is thinking, and the text box waits for the user' "$(holds "$(state_is thinking) && $waiting" 5)"
check 'the popup has the focus, and none of its answers does' "$(holds "document.activeElement === $popup" 2)"
check 'it has the four answers Hermes offers' "$(holds "$popup.querySelectorAll('button').length === 4" 2)"
if [[ -n ${SCREENSHOT-} ]]; then agent-browser screenshot "$SCREENSHOT" >/dev/null; fi
agent-browser press Escape >/dev/null
check 'Escape does not close it' "$(holds "$popup" 2)"
button 'Allow once'
check 'allowing closes it, and gives the focus back to the text box' \
  "$(holds "!$popup && document.activeElement === $text_box" 5)"
check 'the transcript names the tool, and the reply follows' \
  "$(holds "chatCheck.said().includes('terminal') && $replied" 40)"
check 'the tool ran' "$([[ $(result) == *ran-42* ]] && echo true)"

ask 'ask me first again'
button Deny
check 'denying closes it' "$(holds "!$popup" 5)"
check 'and the turn still ends with a reply' "$(holds "$replied" 40)"
denied=$(result)
check 'the tool did not run' "$([[ $denied == *'denied by user'* && $denied != *ran-42* ]] && echo true)"

ask 'ask me first, once more'
button Chats
check 'leaving the page takes the popup with it' "$(holds "!$popup" 5)"
open_companions
check 'coming back shows it again, with the tool, and the avatar thinking' \
  "$(holds "$popup?.textContent.includes('terminal') && $(state_is thinking)")"
send_message 'never mind'
check 'a message sent instead takes it away, and is answered' \
  "$(holds "!$popup && chatCheck.said().includes('never mind') && $replied" 40)"

ask 'ask me first, and be left'
old=$(agent-browser eval "chatCheck.current('default')" | jq --raw-output .)
button 'New conversation'
check 'a new conversation takes the popup away' "$(holds "!$popup && chatCheck.said() === 'Nothing said yet.'" 5)"
withdrawn=false
for _ in {1..25}; do
  withdrawn=$(agent-browser eval "chatCheck.left('default', '$old').then((left) => left.running === false && left.waiting === 0)")
  if [[ $withdrawn == true ]]; then break; fi
  sleep 0.2
done
check 'and Hermes no longer waits for the answer' "$withdrawn"

finish
