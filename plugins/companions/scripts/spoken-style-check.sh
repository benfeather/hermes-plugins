#!/usr/bin/env bash
# spoken-style-check.sh: checks on a running dev stack that the spoken-style section is in the system
# prompt of a companion session that starts with the switch on, and in no other: not in one that existed
# before, nor in a normal Webapp chat with the switch on or off. It leaves the switch off. It needs
# `agent-browser`, `docker` and `jq`, and finds the stack through HERMES_PORT and COMPOSE_PROJECT_NAME.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
# shellcheck source-path=SCRIPTDIR source=webapp.sh
source "$here/webapp.sh"
# shellcheck source-path=SCRIPTDIR source=speech-settings.sh
source "$here/speech-settings.sh"

# Whether the prompt of a session of `default` has a text, which is that of the spoken-style part unless
# another is given, once its first turn has stored one
has_section() {
  local answer="" text=${2:-read aloud by a text-to-speech voice}
  for _ in {1..10}; do
    answer=$(docker exec --user 10000 "$hermes" hermes sessions export --session-id "$1" - |
      jq --arg text "$text" '.system_prompt // empty | contains($text)')
    if [[ -n $answer ]]; then break; fi
    sleep 0.5
  done
  echo "${answer:-no prompt}"
}
sessions() {
  agent-browser eval "fetch('/api/profiles/sessions?profile=default&limit=100').then((r) => r.json())
    .then(({sessions}) => sessions.map(({id}) => id).join('\n'))" | jq --raw-output . | sort
}
current() {
  agent-browser eval "fetch('/api/plugins/companions/current-sessions/default').then((r) => r.json())
    .then(({session_id}) => session_id)" | jq --raw-output .
}
answered="document.querySelector('.companions-transcript li:last-child')?.dataset.role === 'agent'"
talk() {
  send_message "$1"
  check "the companion answers \"$1\"" "$(holds "$answered")"
}
# Starts a normal Webapp chat, and sets `chat` to its session
normal_chat() {
  local before
  before=$(sessions)
  agent-browser eval "location.hash = '#/'" >/dev/null
  until_shows 'textbox "Message Hermes"'
  agent-browser find role textbox fill "$1" --name 'Message Hermes' >/dev/null
  agent-browser press Enter >/dev/null
  chat=
  for _ in {1..40}; do
    chat=$(comm -13 <(echo "$before") <(sessions) | head -n 1)
    if [[ -n $chat ]]; then return; fi
    sleep 0.5
  done
  echo "$0: the normal chat was never listed" >&2
  exit 1
}

open_webapp
trap 'forget_speech_settings; agent-browser close >/dev/null 2>&1 || true' EXIT
forget_speech_settings
files=$(hermes_files)
normal_chat 'a normal chat with the switch off'
normal_off=$chat

open_companions
pick_profile default
button 'New conversation'
talk 'from before the switch'
old=$(current)
check 'a companion session has no section with the switch off' "$(is "$(has_section "$old")" false)"
open_drawer
agent-browser find role switch click --name 'spoken-style' >/dev/null
check 'the switch turns on' "$(holds "document.querySelector('.companions-switch input').checked")"
check 'and says it applies from the next conversation' \
  "$(holds "document.querySelector('.companions-settings').textContent.includes('from the next conversation')")"
talk 'in the same session'
button 'New conversation'
talk 'in a new session'
new=$(current)
normal_chat 'a normal chat with the switch on'

any_part='## Plugin Context: companions'
check 'a companion session is told of its face' "$(is "$(has_section "$old" '[face:happy]')" true)"
check 'the new conversation is another session' "$([[ $new != "$old" ]] && echo true)"
check 'and has the section' "$(is "$(has_section "$new")" true)"
check 'the one from before still has none' "$(is "$(has_section "$old")" false)"
check 'a normal chat has none with the switch on' "$(is "$(has_section "$chat" "$any_part")" false)"
check 'nor with it off' "$(is "$(has_section "$normal_off" "$any_part")" false)"
check 'no config or soul was written' "$(is "$(hermes_files)" "$files")"
finish
