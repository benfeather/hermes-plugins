#!/usr/bin/env bash
# upload-check.sh: checks on a running dev stack that an avatar and a backdrop uploaded on the Companions
# page show for their profile only, that refused files say why and leave nothing on disk, that both files
# are still served after the stack restarts, in another browser, and that a reset deletes them. It
# replaces what the `coder` and `default` profiles have, and restarts the stack that COMPOSE_PROJECT_NAME
# names. It takes the VRM file to upload, or uses the bundled one, and needs `agent-browser`, `docker`
# and `jq`.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
root=$here/../../..
model=$(realpath "${1:-$here/../dashboard/defaults/avatar.vrm}")
# shellcheck source-path=SCRIPTDIR source=webapp.sh
source "$here/webapp.sh"

made=$(mktemp -d)
trap 'rm -rf "$made"; agent-browser close >/dev/null 2>&1 || true' EXIT
echo 'only text' >"$made/renamed.vrm"
printf 'glTF\2\0\0\0\30\0\0\0\4\0\0\0JSON{}  ' >"$made/plain.vrm"
head -c 110000000 /dev/zero >"$made/large.vrm"
base64 --decode >"$made/backdrop.png" \
  <<<'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkqPtfDwAEOwIAhdYOFwAAAABJRU5ErkJggg=='

api() {
  agent-browser eval "fetch('/api/plugins/companions$1', {method: '${2:-GET}'}).then((r) => r.text())" |
    jq --raw-output .
}
path_of() { api "/companions/$1" | jq --raw-output ".$2.path // empty"; }
stored() {
  docker compose --file "$root/dev-stack/compose.yaml" exec -T hermes \
    sh -c 'cat /opt/data/plugin-data/companions/files/* 2>/dev/null | wc -c' | tr -d ' '
}
size() { wc -c <"$1" | tr -d ' '; }
served() {
  agent-browser eval "fetch('/api/plugins/companions$1').then((r) => r.arrayBuffer()).then((b) =>
    crypto.subtle.digest('SHA-256', b)).then((d) => new Uint8Array(d).toHex())" | jq --raw-output .
}
sha() { shasum --algorithm 256 "$1" | cut -d ' ' -f 1; }
is() { if [[ $1 == "$2" ]]; then echo true; else echo "false: $1, not $2"; fi; }
panel="document.querySelector('.companions-settings')"
open_drawer() {
  button 'Companion settings'
  agent-browser wait --fn "$panel?.querySelector('input[type=file]')" >/dev/null
}
upload() { agent-browser upload "input[aria-label=\"Upload $1\"]" "$2" >/dev/null; }
refuses() {
  upload avatar "$made/$1.vrm"
  check "a $1 file is refused, saying why" \
    "$(holds "$panel.querySelector('[role=alert]')?.textContent.includes('$2')")"
}
# Forgets the files fetched so far. Hermes alone fills the browser's list of them, which then stops
forget_fetches() {
  agent-browser eval 'performance.setResourceTimingBufferSize(5000); performance.clearResourceTimings()' >/dev/null
}
# Whether the page has since fetched that file and is no longer loading an avatar
shows_avatar() {
  holds "performance.getEntriesByType('resource').some(({ name }) => name.endsWith('$1')) &&
    document.querySelector('.companions-status').textContent === ''"
}
has_backdrop() { holds "document.querySelector('.companions-backdrop')?.naturalWidth > 0"; }
has_no_backdrop() { holds "!document.querySelector('.companions-backdrop')"; }

open_webapp
for profile in default coder; do
  api "/companions/$profile/avatar" DELETE >/dev/null
  api "/companions/$profile/backdrop" DELETE >/dev/null
done
open_companions
pick_profile coder
open_drawer
refuses renamed 'not a 3D model'
refuses plain 'no VRM data'
refuses large '100 MB'
check 'refused files leave nothing on disk' "$(is "$(stored)" 0)"

forget_fetches
upload avatar "$model"
check 'the drawer shows what the file says' "$(holds "$panel.querySelector('dl')?.textContent.includes('Author')")"
avatar=$(path_of coder avatar)
check "coder's stage shows the uploaded avatar" "$(shows_avatar "$avatar")"
upload backdrop "$made/backdrop.png"
check "coder's stage has the backdrop" "$(has_backdrop)"
forget_fetches
pick_profile default
check "default's stage has none" "$(has_no_backdrop)"
check "default's stage shows the default avatar" "$(shows_avatar /defaults/avatar)"
agent-browser close >/dev/null

"$root/dev-stack/scripts/up.sh" --restart >/dev/null 2>&1

export AGENT_BROWSER_SESSION=upload-check-second
open_webapp
forget_fetches
open_companions
pick_profile coder
check 'after a restart, another browser shows the avatar' "$(shows_avatar "$avatar")"
check 'and the backdrop' "$(has_backdrop)"
check 'the avatar is served whole' "$(is "$(served "$avatar")" "$(sha "$model")")"
check 'the backdrop too' "$(is "$(served "$(path_of coder backdrop)")" "$(sha "$made/backdrop.png")")"
check 'default has neither' "$(is "$(api /companions/default)" '{"avatar":null,"backdrop":null}')"
check 'only those two files are on disk' \
  "$(is "$(stored)" "$(($(size "$model") + $(size "$made/backdrop.png")))")"

open_drawer
forget_fetches
button 'Reset avatar'
button 'Reset backdrop'
check 'a reset returns to the default avatar' "$(shows_avatar /defaults/avatar)"
check 'and to no backdrop' "$(has_no_backdrop)"
check 'and deletes the files' "$(is "$(stored)" 0)"
finish
