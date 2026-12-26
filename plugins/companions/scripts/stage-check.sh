#!/usr/bin/env bash
# stage-check.sh: opens the Companions page of a running dev stack in a headless browser, and checks
# that each profile's avatar draws, idles and blinks, that its hair moves and its head follows the
# camera, that scrolling stops at its limits, and that the console holds no error. It needs `agent-browser`, `bun` and `jq`, and finds the stack through HERMES_PORT.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
# Named by port, so that checks of two stacks at once do not share a browser
export AGENT_BROWSER_SESSION=companions-stage-check-${HERMES_PORT:-19120}
url=http://localhost:${HERMES_PORT:-19120}
trap 'agent-browser close >/dev/null 2>&1 || true' EXIT

# Hermes greets a new user with a dialog, which can cover the page at any time after sign-in
button() {
  for _ in {1..5}; do
    if agent-browser find role button click --name "$1" >/dev/null 2>&1; then return; fi
    agent-browser find role button click --name 'get to work' >/dev/null 2>&1 || true
    sleep 0.5
  done
  echo "stage-check: could not press: $1" >&2
  exit 1
}
shows() { agent-browser snapshot -i | grep --quiet --ignore-case -- "$1"; }
value() { agent-browser eval "$1.then(JSON.stringify)" | jq --raw-output "fromjson | $2"; }

# Orbits the camera with the mouse from one x to another, and lets the head catch up
orbit() {
  agent-browser mouse move "$1" 400 >/dev/null
  agent-browser mouse down >/dev/null
  agent-browser mouse move "$2" 400 >/dev/null
  agent-browser mouse up >/dev/null
  sleep 1.5
}

until_shows() {
  for _ in {1..40}; do
    if shows "$1"; then return; fi
    sleep 0.5
  done
  echo "stage-check: the Webapp never showed: $1" >&2
  exit 1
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

agent-browser open "$url" >/dev/null
agent-browser set viewport 1280 800 >/dev/null
until_shows 'textbox "PASSWORD"'
agent-browser fill 'input[name=username]' dev >/dev/null
agent-browser fill 'input[name=password]' dev >/dev/null
agent-browser press Enter >/dev/null
until_shows 'button "Hermes Market"'

if ! shows 'button "Companions"'; then
  button 'Hermes Market'
  until_shows 'button "Installed'
  button Installed
  until_shows 'switch "Companions"'
  agent-browser find role switch click --name Companions >/dev/null
  # The market's own row has the same name as the sidebar entry this waits for
  sleep 2
fi

agent-browser eval "$(bun build --no-bundle "$here/stage-check.ts"); undefined" >/dev/null
button Companions
agent-browser wait '.companions-picker button:not([disabled])' >/dev/null
for profile in default coder; do
  agent-browser find role combobox click --name Profile >/dev/null
  until_shows "option \"$profile\""
  agent-browser find role option click --name "$profile" >/dev/null
  sleep 2
  check "$profile's avatar draws" "$(value 'stageCheck.drawn()' '. > 0.05')"
  check "$profile's avatar moves" "$(value 'stageCheck.moved()' '. > 0')"
  check "$profile's hair moves" "$(value 'stageCheck.hairMoved()' '. > 0.001')"
done
check 'the avatar blinks' "$(value 'stageCheck.blinks()' .)"
# The sine of the difference, as a heading wraps at half a turn
orbit 700 900
right=$(value 'stageCheck.heading()' .)
orbit 900 500
left=$(value 'stageCheck.heading()' .)
check 'the head follows the camera a little' \
  "$(jq --null-input "$left - $right | sin | fabs | . > 0.1 and . < 0.8")"
orbit 700 900
check 'scrolling zooms, and stops at both limits' "$(value 'stageCheck.zoom()' \
  '.near > .far * 1.5 and (.far - .farther | fabs) < 0.01 and (.near - .nearer | fabs) < 0.02')"

errors=$(agent-browser console | grep '^\[error\]' || true)$(agent-browser errors)
check 'the console holds no error' "$([[ -z $errors ]] && echo true)"
if [[ -n $errors ]]; then echo "$errors" >&2; fi
exit "$failed"
