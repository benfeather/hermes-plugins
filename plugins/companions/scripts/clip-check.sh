#!/usr/bin/env bash
# clip-check.sh: checks on a running dev stack that a clip uploaded as a gesture plays once and the avatar
# returns to its state's clip without a jump, that one assigned to `idle` is its profile's only, that both
# are there after the stack restarts, in another browser, that refused files say why, and that a deleted
# clip's file is gone and the default back. It deletes the clips that the `coder` and `default` profiles
# have, and restarts the stack that COMPOSE_PROJECT_NAME names. It needs `agent-browser`, `bun`, `docker`
# and `jq`.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
root=$here/../../..
# A browser refuses to read an upload whose path has a `..`
clips=$(realpath "$here/../dashboard/defaults/clips")
# shellcheck source-path=SCRIPTDIR source=webapp.sh
source "$here/webapp.sh"

made=$(mktemp -d)
trap 'rm -rf "${made:?}"; agent-browser close >/dev/null 2>&1 || true' EXIT
echo 'only text' >"$made/text.vrma"
printf 'glTF\2\0\0\0\30\0\0\0\4\0\0\0JSON{}  ' >"$made/plain.vrma"
head -c 11000000 /dev/zero >"$made/large.vrma"

page() { agent-browser eval "Promise.resolve($1).then(JSON.stringify)" | jq --compact-output "fromjson | $2"; }
api() { page "fetch('/api/plugins/companions$1', {method: '${2:-GET}'}).then((r) => r.json())" "${3:-.}"; }
clip_of() { api "/clips/$1" GET ".[] | select(.state == \"$2\" or .gesture == \"$2\") | .id" | jq --raw-output .; }
in_hermes() { docker compose --file "$root/dev-stack/compose.yaml" exec -T hermes "$@"; }
on_disk() { if in_hermes test -e "/opt/data/plugin-data/companions/files/$1"; then echo true; else echo false; fi; }
is() { if [[ $1 == "$2" ]]; then echo true; else echo "false: $1, not $2"; fi; }
panel="document.querySelector('.companions-settings section[aria-label=Clips]')"
open_drawer() {
  button 'Companion settings'
  agent-browser wait --fn "$panel?.querySelector('input[type=file]')" >/dev/null
}
upload() { agent-browser upload 'input[aria-label="Upload clip"]' "$1" >/dev/null; }
new_name() { agent-browser fill '.companions-new-clip input:not([type=file])' "$1" >/dev/null; }
refuses() {
  upload "$made/$1.vrma"
  check "a $1 file is refused, saying why" \
    "$(holds "$panel.querySelector('[role=alert]')?.textContent.includes('$2')")"
}
has_row() { holds "$panel?.querySelector('li[aria-label=\"$1\"]')"; }
# Forgets the files fetched so far. Hermes alone fills the browser's list of them, which then stops
forget_fetches() {
  agent-browser eval 'performance.setResourceTimingBufferSize(5000); performance.clearResourceTimings()' >/dev/null
}
# Whether the page has since fetched that file and is no longer loading an avatar
plays() {
  holds "performance.getEntriesByType('resource').some(({ name }) => name.endsWith('$1')) &&
    document.querySelector('.companions-status').textContent === ''"
}
fetched_own() {
  page "performance.getEntriesByType('resource').some(({ name }) => name.includes('/clip-files/'))" .
}
served() {
  page "fetch('/api/plugins/companions/clip-files/$1').then((r) => r.arrayBuffer()).then((b) =>
    crypto.subtle.digest('SHA-256', b)).then((d) => new Uint8Array(d).toHex())" . | jq --raw-output .
}
sha() { shasum --algorithm 256 "$1" | cut -d ' ' -f 1; }
delete_all() {
  for profile in default coder; do
    for id in $(api "/clips/$profile" GET '.[].id' | jq --raw-output .); do
      api "/clips/$profile/$id" DELETE >/dev/null
    done
  done
}

open_webapp
delete_all
agent-browser eval "$(bun build --no-bundle "$here/clip-check.ts"); undefined" >/dev/null
open_companions
pick_profile coder
# An earlier check may have left a turn in hand, and the thinking clip is the one the gesture plays
button 'New conversation'
open_drawer
new_name fold
refuses text 'not a VRM animation'
refuses large '10 MB'
refuses plain 'not a VRM animation'
check 'and the profile has no clip' "$(is "$(api /clips/coder)" '[]')"

# The idle clip itself swings the forearm by about 0.1 radians, and folding turns it by 1.3.
# Its last pose is as far from the idle one as any, so a cut back to idle would show
upload "$clips/folded-arms.vrma"
check 'the gesture is listed by its name' "$(has_row fold)"
agent-browser eval 'clipCheck.start(); undefined' >/dev/null
button 'Play fold'
check 'the gesture moves the arms' "$(holds 'clipCheck.away() > 0.5')"
check 'and they come back' "$(holds 'clipCheck.away() < 0.2')"
sleep 2
moved=$(page 'clipCheck.stop()' .)
check "it played once: $moved" "$(jq '.times == 1 and .end < 0.2' <<<"$moved")"
check 'and nothing jumped' "$(jq '.step < .farthest / 4' <<<"$moved")"

agent-browser click '.companions-new-clip [role=combobox]' >/dev/null
until_shows 'option "Idle"'
agent-browser find role option click --name Idle >/dev/null
forget_fetches
upload "$clips/talking.vrma"
check 'the idle clip is listed' "$(has_row 'the idle clip')"
idle=$(clip_of coder idle)
gesture=$(clip_of coder fold)
check "coder's stage plays it" "$(plays "/clip-files/$idle")"
forget_fetches
pick_profile default
check "default's stage plays the default idle clip" "$(plays /defaults/clips/idle)"
check 'and none of the clips' "$(is "$(fetched_own)" false)"
check 'default has no clip of its own' "$(is "$(api /clips/default)" '[]')"
agent-browser close >/dev/null

"$root/dev-stack/scripts/up.sh" --restart >/dev/null 2>&1

export AGENT_BROWSER_SESSION=clip-check-second
open_webapp
forget_fetches
open_companions
pick_profile coder
check "after a restart, another browser plays coder's idle clip" "$(plays "/clip-files/$idle")"
check 'which is served whole' "$(is "$(served "$idle")" "$(sha "$clips/talking.vrma")")"
check 'the gesture too' "$(is "$(served "$gesture")" "$(sha "$clips/folded-arms.vrma")")"
open_drawer
check 'and is still listed' "$(has_row fold)"

check "the idle clip's file is on disk" "$(on_disk "$idle")"
forget_fetches
button 'Delete the idle clip'
check 'deleting it brings the default back' "$(plays /defaults/clips/idle)"
check 'and deletes its file' "$(is "$(on_disk "$idle")" false)"
check "and leaves the gesture's" "$(on_disk "$gesture")"
delete_all
finish
