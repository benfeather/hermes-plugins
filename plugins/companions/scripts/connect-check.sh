#!/usr/bin/env bash
# connect-check.sh: checks on a running dev stack that a turn which waits for the user to connect apps
# is answered on the Companions page: an app that needs a key, one that needs a sign-in, one that fails,
# two of which one is skipped, one still open when the page is loaded again, one that is over
# elsewhere, one that a message interrupts, one open when the connection to Hermes is lost, and one that
# a new conversation leaves behind. The apps are notes-server.py, run inside the stack, where the check
# also plays the browser's visit to the sign-in page. It gives the stack that COMPOSE_PROJECT_NAME names
# the model of slow-model.sh, and takes it back after, with the apps and the key. An account that Nous
# hosts, such as Gmail, needs a real sign-in, which this does not try. It needs `agent-browser`, `bun`,
# `docker` and `jq`, and finds the stack through HERMES_PORT.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
# shellcheck source-path=SCRIPTDIR source=webapp.sh
source "$here/webapp.sh"

hermes=$(docker compose -f "$here/../../../dev-stack/compose.yaml" ps --quiet hermes)
in_hermes() { docker exec --user 10000 "$hermes" "$@"; }
notes_server=/plugins/plugins/companions/scripts/notes-server.py
secret=made-up-secret-42

forget_apps() {
  in_hermes pkill --full "$notes_server 8011" || true
  # Removing an app asks first, and takes the end of its input for a yes
  in_hermes sh -c "sed -i '/^NOTES_KEY=/d' /opt/data/.env
    for app in notes recipes calendar; do hermes mcp remove check-\$app; done" \
    </dev/null >/dev/null 2>&1 || true
}

card="document.querySelector('.companions-app-connection[role=dialog]')"
app() { echo "$card?.querySelector('li[aria-label=\"$1\"]')"; }
thinking="document.querySelector('.companions').dataset.state === 'thinking'"
waiting="document.querySelector('.companions-text-box [role=status]').textContent ===
  'The agent is waiting for your answer'"
replied="document.querySelector('.companions-transcript li:last-child')
  ?.textContent.match(/slow reply/g)?.length === 6"

lost="document.querySelector('.companions-foot [role=alert]')?.textContent.includes('connection to Hermes was lost')"

load_page_half() {
  local half
  for half in chat connect; do
    agent-browser eval "$(bun build --no-bundle "$here/$half-check.ts"); undefined" >/dev/null
  done
}

profile=default
# What the model was told of the last apps, as a jq filter reads it
told() {
  agent-browser eval "chatCheck.results('$profile').then((all) => all.at(-1) ?? '{}')" |
    jq --raw-output --compact-output "fromjson | $1"
}
# A card that never shows leaves the rest nothing to press, and stops the check
ask() {
  send_message "$1"
  local asked
  asked=$(holds "$(app "$2")")
  check "\"$1\" shows its card" "$asked"
  [[ $asked == true ]] || finish
}
ends_told() {
  check "$1: the card closes, and the reply follows" "$(holds "!$card && $replied" 40)"
  local states
  states=$(told '[.targets[].state]')
  check "$1: the agent is told $2 (it was told $states)" "$([[ $states == "$2" ]] && echo true)"
}
picture() {
  if [[ -n ${SCREENSHOT-} ]]; then agent-browser screenshot "$SCREENSHOT-$1.png" >/dev/null; fi
}

forget_apps
trap 'agent-browser close >/dev/null 2>&1 || true; forget_apps; "$here/slow-model.sh" --stop' EXIT
"$here/slow-model.sh"
docker exec --detach --user 10000 "$hermes" python3 "$notes_server" 8011

open_webapp
load_page_half
open_companions
button 'New conversation'
agent-browser wait --text 'Nothing said yet.' >/dev/null

ask 'connect my notes' 'Check Notes'
check 'the avatar is thinking, and the text box waits for the user' "$(holds "$thinking && $waiting" 5)"
check 'the card has the focus, and says what the app runs' \
  "$(holds "document.activeElement === $card && $card.textContent.includes('$notes_server --locked')" 5)"
check 'an app without its key cannot be allowed' "$(holds "$card.querySelector('[type=submit]').disabled" 2)"
picture key
agent-browser fill '.companions-app-connection input[type=password]' "$secret" >/dev/null
button Allow
ends_told 'an app with its key' '["connected"]'
stored=$(in_hermes grep --count "^NOTES_KEY=.*$secret" /opt/data/.env || true)
shown=$(agent-browser eval "document.body.innerHTML.includes('$secret') ||
  JSON.stringify([localStorage, sessionStorage]).includes('$secret')")
heard=$(agent-browser eval "chatCheck.results('$profile').then((all) => all.join().includes('$secret'))")
check "the key reaches Hermes alone, neither the page nor the agent (stored $stored, shown $shown, told $heard)" \
  "$([[ $stored == 1 && $shown == false && $heard == false ]] && echo true)"

ask 'connect my calendar' 'Check Calendar'
button Allow
link="$(app 'Check Calendar')?.querySelector('a[target=_blank]')"
check 'an app with a sign-in offers its page' "$(holds "$link" 30)"
picture sign-in
signed_in=$(in_hermes curl --silent --location --output /dev/null --write-out '%{http_code}' \
  "$(agent-browser eval "$link.href" | jq --raw-output .)")
check "the visit to it ends at Hermes (it answered $signed_in)" "$([[ $signed_in == 200 ]] && echo true)"
ends_told 'an app that was signed in to' '["connected"]'

ask 'connect a broken app' 'Check Broken'
button Allow
did_fail="$(app 'Check Broken')?.dataset.state === 'failed'"
check 'an app that fails says so, and can be tried again' \
  "$(holds "$did_fail && $card.querySelector('[type=submit]').textContent === 'Try again'" 40)"
picture failed
button Skip
ends_told 'an app that failed, skipped' '["skipped"]'

ask 'connect two apps' 'Check Diary'
agent-browser click '.companions-app-connection li[aria-label="Check Diary"] button[type=button]' >/dev/null
check 'one of two is skipped, and the other still waits' \
  "$(holds "$(app 'Check Diary').dataset.state === 'skipped' && $(app 'Check Recipes').dataset.state === 'pending'" 5)"
picture two
agent-browser reload >/dev/null
until_shows 'button "Companions"'
load_page_half
open_companions
check 'after the page is loaded again, the card shows as far as it had got, and the avatar is thinking' \
  "$(holds "$(app 'Check Diary')?.dataset.state === 'skipped' && $(app 'Check Recipes') && $thinking")"
button Allow
ends_told 'the other of the two' '["skipped","connected"]'

ask 'connect a broken app' 'Check Broken'
agent-browser eval 'connectCheck.endElsewhere(); undefined' >/dev/null
ends_told 'a wait that ends elsewhere' '["not_connected"]'

ask 'connect a broken app' 'Check Broken'
send_message 'never mind'
check 'a message instead closes the card, and is answered' "$(holds "!$card && $replied" 40)"

ask 'connect two apps' 'Check Diary'
agent-browser click '.companions-app-connection li[aria-label="Check Diary"] button[type=button]' >/dev/null
check 'one of two is skipped before the connection to Hermes is lost' \
  "$(holds "$(app 'Check Diary').dataset.state === 'skipped'" 5)"
agent-browser eval 'chatCheck.drop(5000)' >/dev/null
check 'a lost connection takes the card away, and the avatar is idle' \
  "$(holds "!$card && $lost && document.querySelector('.companions').dataset.state === 'idle'" 5)"
check 'once it is back, the card shows as far as it had got' \
  "$(holds "!$lost && $(app 'Check Diary')?.dataset.state === 'skipped' && $(app 'Check Recipes') && $thinking" 20)"

old=$(agent-browser eval "chatCheck.current('default')" | jq --raw-output .)
check 'Hermes waits for the answer' \
  "$(agent-browser eval "chatCheck.left('default', '$old').then((left) => left.waiting > 0)")"
button 'New conversation'
check 'a new conversation takes the card away' "$(holds "!$card && chatCheck.said() === 'Nothing said yet.'" 5)"
withdrawn=false
for _ in {1..25}; do
  withdrawn=$(agent-browser eval "chatCheck.left('default', '$old').then((left) => left.running === false && left.waiting === 0)")
  if [[ $withdrawn == true ]]; then break; fi
  sleep 0.2
done
check 'and Hermes no longer waits for the answer' "$withdrawn"

pick_profile coder
profile=coder
button 'New conversation'
agent-browser wait --text 'Nothing said yet.' >/dev/null
ask 'connect two apps' 'Check Diary'
button 'Skip the rest'
ends_told "another profile's apps" '["skipped","skipped"]'

finish
