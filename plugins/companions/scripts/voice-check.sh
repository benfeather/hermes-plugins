#!/usr/bin/env bash
# voice-check.sh: checks on a running dev stack that a companion speaks in the voice picked in its
# settings drawer and in Hermes' configured one without, each profile in its own, that a preview hands
# the agent nothing, and that no Hermes config or soul was written. It tells voices apart by their median
# pitch, and leaves both profiles with the configured voice. It needs `agent-browser`, `bun`, `docker`
# and `jq`, and finds the stack through HERMES_PORT and COMPOSE_PROJECT_NAME.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
# shellcheck source-path=SCRIPTDIR source=webapp.sh
source "$here/webapp.sh"
# shellcheck source-path=SCRIPTDIR source=speech-settings.sh
source "$here/speech-settings.sh"

LOW_VOICE=en-GB-RyanNeural
HIGH_VOICE=en-US-AnaNeural

field=".companions-settings input[aria-label=Voice]"
higher() {
  jq --null-input --argjson one "$1" --argjson other "$2" \
    '$one != null and $other != null and $one > 1.15 * $other'
}
# Sets `pitch` to that of the first sound since `voiceCheck.reset()`
hear() {
  check "$1 is heard" "$(holds 'voiceCheck.heard()')"
  pitch=$(page 'voiceCheck.pitch()')
}
preview() {
  agent-browser eval 'voiceCheck.reset()' >/dev/null
  button 'Preview voice'
  hear "$1"
  check 'and hands the agent nothing' "$(is "$(page 'voiceCheck.handed()')" 0)"
}
# A new conversation cuts off what the last one still says
talk() {
  button 'New conversation'
  agent-browser eval 'voiceCheck.reset()' >/dev/null
  send_message 'hello'
  hear "$1's reply"
}
choose_voice() {
  open_drawer
  agent-browser wait "$field" >/dev/null
  agent-browser fill "$field" "$1" >/dev/null
}

open_webapp
trap 'forget_speech_settings; agent-browser close >/dev/null 2>&1 || true' EXIT
forget_speech_settings
files=$(hermes_files)
agent-browser eval "$(bun build --no-bundle "$here/voice-check.ts"); undefined" >/dev/null
open_companions

pick_profile coder
open_drawer
check "the voice field lists the provider's voices" "$(holds "document.querySelector('$field').list.options.length > 100")"
preview 'the configured voice'
configured=$pitch
choose_voice "$LOW_VOICE"
holds "!document.querySelector('.companions-settings button:disabled')" >/dev/null
preview 'the picked voice'
check "it is lower: $pitch Hz, not $configured Hz" "$(higher "$configured" "$pitch")"
talk coder
low=$pitch
check "coder replies in it: $low Hz" "$(higher "$configured" "$low")"

pick_profile default
talk default
check "default replies in the configured voice: $pitch Hz" "$(higher "$pitch" "$low")"
choose_voice "$HIGH_VOICE"
agent-browser press Enter >/dev/null
talk default
check "then in a higher one of its own: $pitch Hz" "$(higher "$pitch" "$configured")"
pick_profile coder
talk coder
check "while coder keeps its low one: $pitch Hz" "$(higher "$configured" "$pitch")"
check 'no config or soul was written' "$(is "$(hermes_files)" "$files")"
finish
