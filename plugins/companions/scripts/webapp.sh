# shellcheck shell=bash
# webapp.sh: sourced by a check to drive the Webapp of a running dev stack in a headless browser, found
# through HERMES_PORT. It needs `agent-browser` and `jq`.
AGENT_BROWSER_SESSION=$(basename "$0" .sh)
export AGENT_BROWSER_SESSION
trap 'agent-browser close >/dev/null 2>&1 || true' EXIT

# Hermes greets a new user with a dialog, which can cover the page at any time after sign-in
button() {
  for _ in {1..5}; do
    if agent-browser find role button click --name "$1" >/dev/null 2>&1; then return; fi
    agent-browser find role button click --name 'get to work' >/dev/null 2>&1 || true
    sleep 0.5
  done
  echo "$0: could not press: $1" >&2
  exit 1
}

shows() { agent-browser snapshot -i | grep --quiet --ignore-case -- "$1"; }

until_shows() {
  for _ in {1..40}; do
    if shows "$1"; then return; fi
    sleep 0.5
  done
  echo "$0: the Webapp never showed: $1" >&2
  exit 1
}

# Whether a JavaScript expression comes to hold on the page within its seconds
holds() {
  local expression=$1 seconds=${2:-20}
  for ((i = 0; i < seconds * 5; i++)); do
    if [[ $(agent-browser eval "Boolean($expression)" 2>/dev/null) == true ]]; then
      echo true
      return
    fi
    sleep 0.2
  done
  echo false
}

failed=0
check() {
  local claim=$1 result=$2
  if [[ $result == true ]]; then
    echo "ok: $claim"
  else
    echo "FAILED: $claim" >&2
    failed=1
  fi
}

# Ends the script, failing if a check did
finish() { exit "$failed"; }

# Signs in to a fresh browser, and turns the Companions plugin on in it
open_webapp() {
  agent-browser open "http://localhost:${HERMES_PORT:-19120}" >/dev/null
  agent-browser set viewport 1280 800 >/dev/null
  until_shows 'textbox "PASSWORD"'
  agent-browser fill 'input[name=username]' dev >/dev/null
  agent-browser fill 'input[name=password]' dev >/dev/null
  agent-browser press Enter >/dev/null
  until_shows 'button "Hermes Market"'
  if shows 'button "Companions"'; then return; fi
  button 'Hermes Market'
  until_shows 'button "Installed'
  button Installed
  until_shows 'switch "Companions"'
  agent-browser find role switch click --name Companions >/dev/null
  # The market's own row has the same name as the sidebar entry this waits for
  sleep 2
}

open_companions() {
  button Companions
  agent-browser wait '.companions-picker button:not([disabled])' >/dev/null
}

# The Webapp's list gives the focus back to the picker a moment after it closes, which would take it from
# a message that is typed next, whose Enter would then open the list again
pick_profile() {
  agent-browser find role combobox click --name Profile >/dev/null
  until_shows "option \"$1\""
  agent-browser find role option click --name "$1" >/dev/null
  if [[ $(holds "document.activeElement.matches('.companions-picker [role=combobox][aria-expanded=false]')" 5) != true ]]; then
    echo "$0: the list of profiles stayed open" >&2
    exit 1
  fi
}

send_message() {
  agent-browser fill '.companions-text-box textarea' "$1" >/dev/null
  agent-browser press Enter >/dev/null
}
