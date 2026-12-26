#!/usr/bin/env bash
# chat-check.sh: checks on a running dev stack that a message sent from the Companions page is stored in
# a session of the picked profile and listed for it, that each profile keeps its own, that the normal
# chat can continue it, and that a new
# conversation leaves the old one listed. It needs `agent-browser`, `bun` and `jq`, and finds the stack
# through HERMES_PORT.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
# shellcheck source-path=SCRIPTDIR source=webapp.sh
source "$here/webapp.sh"

run=$(date +%s)
value() { agent-browser eval "$1.then(JSON.stringify)" | jq --raw-output "fromjson | $2"; }
load_page_half() {
  agent-browser eval "$(bun build --no-bundle "$here/chat-check.ts"); undefined" >/dev/null
}

# Sends a message, waits for its reply to end, and checks where Hermes keeps it. Sets `session`
session=
talk() {
  local profile=$1 text=$2
  send_message "$text"
  check "$profile answers \"$text\"" "$(holds "chatCheck.said().includes('$text') &&
    document.querySelector('.companions-transcript li:last-child').dataset.role === 'agent' &&
    document.querySelector('.companions').dataset.state === 'idle'" 40)"
  session=$(value "chatCheck.current('$profile')" .)
  check "$profile's session holds the message and the reply" \
    "$(value "chatCheck.stored('$profile', '$session', '$text')" '.asked and .answered')"
  check "$profile's session list has it" "$(value "chatCheck.listed('$profile', '$session')" .)"
}

open_webapp
load_page_half
open_companions

for profile in default coder; do
  pick_profile "$profile"
  button 'New conversation'
  check "$profile starts a new conversation empty" "$(holds "chatCheck.said() === 'Nothing said yet.'")"
  talk "$profile" "hello $profile $run"
done
of_coder=$session

pick_profile default
check 'default shows its own conversation again' \
  "$(holds "chatCheck.said().includes('hello default $run') && !chatCheck.said().includes('hello coder $run')")"
first=$(value "chatCheck.current('default')" .)

agent-browser eval "location.hash = '#/$first?profile=default'" >/dev/null
until_shows 'textbox "Message Hermes"'
check "the normal chat shows the session's messages" "$(holds "document.body.innerText.includes('hello default $run')")"
agent-browser find role textbox fill "from the chat $run" --name 'Message Hermes' >/dev/null
agent-browser press Enter >/dev/null
agent-browser wait --text "from the chat $run" >/dev/null
open_companions
check 'a message from the normal chat shows in the transcript' \
  "$(holds "chatCheck.said().includes('from the chat $run')")"

agent-browser reload >/dev/null
until_shows 'button "Companions"'
load_page_half
open_companions
check 'a reload resumes the same session' "$(holds "chatCheck.said().includes('hello default $run')")"
talk default "again $run"
check 'which is still the same one' "$([[ $session == "$first" ]] && echo true)"

button 'New conversation'
check 'a new conversation starts empty' "$(holds "chatCheck.said() === 'Nothing said yet.'")"
talk default "anew $run"
check 'it is another session' "$([[ $session != "$first" ]] && echo true)"
check 'the old one is still listed' "$(value "chatCheck.listed('default', '$first')" .)"
check "coder's session has not changed" "$([[ $(value "chatCheck.current('coder')" .) == "$of_coder" ]] && echo true)"

finish
