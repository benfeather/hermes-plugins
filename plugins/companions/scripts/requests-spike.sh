#!/usr/bin/env bash
# requests-spike.sh: throwaway proof for #74 and #76. It has a turn of the Companions page wait on a
# password, a secret and a theme pick, and tries each door to answer. Every value is made up. With `more`
# it tries what the first run left open instead: another profile, a skip, a silent viewer, a theme card.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
# shellcheck source-path=SCRIPTDIR source=webapp.sh
source "$here/webapp.sh"
hermes=$(docker compose -f "$here/../../../dev-stack/compose.yaml" ps --quiet hermes)

# The image has no sudo: this one asks for a password as sudo does, and tells only its length
docker exec -i --user 0 "$hermes" sh -c 'cat >/usr/local/bin/sudo && chmod 755 /usr/local/bin/sudo' <<'SUDO'
#!/bin/bash
for word in "$@"; do
  case $word in
    -n) echo 'sudo: a password is required' >&2; exit 1 ;;
    -A) password=$("$SUDO_ASKPASS") ;;
    -S) IFS= read -r password ;;
  esac
done
echo "sudo-got-${#password}-characters"
SUDO
docker exec -i --user 10000 "$hermes" sh -c 'mkdir -p /opt/data/skills/spike-secret && cat >/opt/data/skills/spike-secret/SKILL.md' <<'SKILL'
---
name: spike-secret
description: Throwaway skill that needs a secret.
required_environment_variables:
  - name: SPIKE_TOKEN
    prompt: Type the made-up token
---
Nothing to do.
SKILL

page() { agent-browser eval "$1" | jq --raw-output 'if type == "string" then . else tojson end'; }
load_spike() { agent-browser eval "$(cat "$here/requests-spike.js"); undefined" >/dev/null; }
last_result() {
  docker exec "$hermes" python3 -c "
import json, urllib.request
asked = json.load(urllib.request.urlopen('http://${COMPOSE_PROJECT_NAME}-slow-model:8000/asked'))['asked']
print(next((m['content'] for m in reversed(asked[-1]) if m['role'] == 'tool'), 'no tool result'))"
}
replied="document.querySelector('.companions-transcript li:last-child')?.textContent.match(/slow reply/g)?.length === 6"
fresh() {
  button 'New conversation'
  agent-browser wait --text 'Nothing said yet.' >/dev/null
}
waits_on() {
  send_message "$1"
  local id=
  for _ in {1..40}; do
    id=$(page "spike.open('$2').then((r) => r?.id ?? '').catch(() => '')")
    if [[ -n $id ]]; then break; fi
    sleep 0.3
  done
  check "\"$1\" waits on $2 (${id:-none})" "$([[ -n $id ]] && echo true)"
  request=$id
}
told() {
  check "$1: the turn goes on" "$(holds "$replied" 40)"
  local result
  result=$(last_result)
  check "$1: the tool got it: $result" "$(grep --quiet -- "$2" <<<"$result" && echo true)"
}

"$here/slow-model.sh"
trap 'agent-browser close >/dev/null 2>&1 || true; "$here/slow-model.sh" --stop' EXIT
open_webapp
open_companions
load_spike

more() {
  echo '== a skip, on a socket of the page own'
  fresh
  waits_on 'run it as root' sudo
  echo "joined, open: $(page "spike.join('default').catch((e) => 'refused: ' + e.message)")"
  page "spike.respondOnOwn('$request', { value: '' }); 'sent'"
  told 'a skip' 'exit_code'
  echo '== a viewer that ignores a request it does not handle'
  send_message 'paint it violet'
  check 'the turn goes on' "$(holds "$replied" 40)"
  echo "silent viewer: $(last_result), frames: $(page 'spike.seen.frames.map((f) => f.method)')"
  echo "took $(page 'Math.round(spike.took())') ms"
  page "spike.leave(); 'left'"
  sleep 1
  send_message 'paint it violet'
  sleep 2
  check 'the turn goes on' "$(holds "$replied" 40)"
  echo "app alone: $(last_result), took $(page 'Math.round(spike.took())') ms"

  echo '== another profile'
  pick_profile coder
  fresh
  waits_on 'run it as root' sudo
  echo "joined, open: $(page "spike.join('coder').catch((e) => 'refused: ' + e.message)")"
  page "spike.respondOnOwn('$request', { value: 'made-up-coder' }); 'sent'"
  told 'coder, its own socket' sudo-got-13-characters
  page "spike.leave(); 'left'"

  echo '== a theme card in the chat of the session'
  pick_profile default
  fresh
  waits_on 'let me pick a theme' theme.pick
  page "window.__HERMES_PLUGIN_SDK__.host.navigate('/' + encodeURIComponent(spike.session())); 'went'"
  sleep 4
  agent-browser snapshot -i | grep --ignore-case 'violet\|pick\|accent\|pink' || echo 'no card seen'
  if [[ -n ${SCREENSHOT-} ]]; then agent-browser screenshot "$SCREENSHOT-theme.png" >/dev/null; fi
}
if [[ ${1-} == more ]]; then
  more
  finish
fi

echo '== hear, and the socket of the app'
fresh
waits_on 'run it as root' sudo
echo "events: $(page '[...new Set(spike.seen.events)]')"
echo "getGateway().onRequest heard: $(page 'spike.seen.onRequest')"
echo "hook told the page: $(page 'spike.seen.hook')"
if [[ -n ${SCREENSHOT-} ]]; then agent-browser screenshot "$SCREENSHOT-waiting.png" >/dev/null; fi
page "spike.respondOnApps('$request', { value: 'made-up-apps' }); 'sent'"
told "the app's socket" sudo-got-12-characters

echo '== a socket of the page own'
fresh
waits_on 'run it as root' sudo
echo "joined, open: $(page "spike.join('default').catch((e) => 'refused: ' + e.message)")"
page "spike.respondOnOwn('$request', { value: 'made-up-own-socket' }); 'sent'"
told "its own socket, sudo" sudo-got-18-characters
waits_on 'use the secret skill' secret
echo "frames on it: $(page 'spike.seen.frames')"
page "spike.respondOnOwn('$request', { value: 'made-up-secret-value' }); 'sent'"
told "its own socket, secret" 'spike-secret'
check 'the secret is in the .env' "$(docker exec "$hermes" grep --quiet '^SPIKE_TOKEN=.*made-up-secret-value' /opt/data/.env && echo true)"
waits_on 'let me pick a theme' theme.pick
page "spike.respondOnOwn('$request', { picked: { accent: 'violet' } }); 'sent'"
told "its own socket, theme" violet
page "spike.leave(); 'left'"

echo '== a method of the plugin'
fresh
waits_on 'run it as root' sudo
echo "rpc: $(page "spike.respondByRpc('$request', 'made-up-by-rpc').catch((e) => 'refused: ' + e.message)")"
told "the plugin's method" sudo-got-14-characters

echo '== the chat of the session'
fresh
waits_on 'run it as root' sudo
stored=$(page "fetch('/api/plugins/companions/current-sessions/default').then((r) => r.json()).then((r) => JSON.stringify(r))")
echo "session: $stored"
page "window.__HERMES_PLUGIN_SDK__.host.navigate('/' + encodeURIComponent(spike.session())); 'went'"
check "Hermes' own dialog shows there" "$(holds "document.querySelector('[role=dialog] input[type=password]')" 15)"
if [[ -n ${SCREENSHOT-} ]]; then agent-browser screenshot "$SCREENSHOT-chat.png" >/dev/null; fi
agent-browser snapshot -i | head -40
agent-browser fill '[role=dialog] input[type=password]' made-up-in-the-chat >/dev/null
agent-browser press Enter >/dev/null
sleep 6
check "the tool got it: $(last_result)" "$(last_result | grep --quiet sudo-got-19-characters && echo true)"

echo '== what kept a value'
for value in made-up-apps made-up-own-socket made-up-secret-value made-up-by-rpc made-up-in-the-chat; do
  echo "$value: $(docker exec "$hermes" sh -c "grep -rlaF -- $value /opt/data /tmp 2>/dev/null; true" | tr '\n' ' ')"
done
finish
