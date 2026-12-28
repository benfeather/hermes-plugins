#!/usr/bin/env bash
# connection-check.sh: checks on a running dev stack that the Companions page says when it loses the
# connection to Hermes in the middle of a reply, and catches up without a reload once it is back: with a
# reply that Hermes went on writing, and after Hermes itself was stopped. It stops and starts the
# `hermes` container of the stack that COMPOSE_PROJECT_NAME names, and gives it the model of
# slow-model.sh while it runs, and the mock one after. It needs `agent-browser`, `bun`, `docker` and
# `jq`, and finds the stack through HERMES_PORT.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
# shellcheck source-path=SCRIPTDIR source=webapp.sh
source "$here/webapp.sh"

state_is() { echo "document.querySelector('.companions').dataset.state === '$1'"; }
last="document.querySelector('.companions-transcript li:last-child')"
replying="$last?.dataset.role === 'agent'"
lost="document.querySelector('.companions-foot [role=alert]')?.textContent.includes('connection to Hermes was lost')"
hermes=$(docker compose -f "$here/../../../dev-stack/compose.yaml" ps --quiet hermes)

"$here/slow-model.sh"
trap 'agent-browser close >/dev/null 2>&1 || true
  docker start "$hermes" >/dev/null
  until docker exec "$hermes" true 2>/dev/null; do sleep 0.5; done
  "$here/slow-model.sh" --stop' EXIT

open_webapp
agent-browser eval "$(bun build --no-bundle "$here/chat-check.ts"); undefined" >/dev/null
open_companions
button 'New conversation'
agent-browser wait --text 'Nothing said yet.' >/dev/null

send_message 'one, at length'
agent-browser wait --fn "$replying" >/dev/null
agent-browser eval "window.sawLost = false
  new MutationObserver(() => { window.sawLost ||= Boolean($lost) }).observe(document.body, { childList: true, subtree: true })
  window.lengthBefore = $last.textContent.length
  chatCheck.drop(0)" >/dev/null
check 'a reply goes on after a drop that is over at once' \
  "$(holds "$last.textContent.length > window.lengthBefore + 100 && !($(state_is idle))" 10)"
check 'and the page never calls it a lost connection' "$(holds '!window.sawLost' 1)"

agent-browser eval 'chatCheck.drop(5000)' >/dev/null
check 'a connection that stays away is said to be lost, and the avatar is idle' \
  "$(holds "$lost && $(state_is idle)" 5)"
check 'the turn that still runs shows again once it is back' "$(holds "!$lost && !($(state_is idle))" 20)"
check 'and ends with its whole reply' \
  "$(holds "$(state_is idle) && $last.textContent.match(/slow reply/g)?.length === 42" 60)"

button 'New conversation'
agent-browser wait --text 'Nothing said yet.' >/dev/null
send_message 'two, at length'
agent-browser wait --fn "$replying" >/dev/null
docker stop --time 3 "$hermes" >/dev/null
check 'when Hermes stops in the middle of a reply, the page says so, idle' "$(holds "$lost && $(state_is idle)" 8)"
send_message 'are you there?'
check 'a message sent meanwhile is given back' \
  "$(holds "document.querySelector('.companions-text-box textarea').value === 'are you there?' && $lost" 10)"
docker start "$hermes" >/dev/null
check 'once Hermes is back, the page shows what the session holds' \
  "$(holds "!document.querySelector('.companions-foot [role=alert]') &&
    chatCheck.said().includes('two, at length') && !chatCheck.said().includes('are you there?')" 60)"
check 'and takes the message' "$(
  button Send
  holds "chatCheck.said().includes('are you there?') && $replying && $(state_is idle)" 30
)"

finish
