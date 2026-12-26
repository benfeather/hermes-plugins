#!/usr/bin/env bash
# clip-check.sh: checks on a running dev stack that a clip uploaded as a gesture plays once and the avatar
# returns to its state's clip without a jump, that one assigned to `idle` is its profile's only, that both
# are there after the stack restarts, in another browser, that refused files say why, and that a deleted
# clip's file is gone and the default back. A made-up FBX in the shape of a Mixamo download plays as a
# gesture, and as a state's clip after the restart. It deletes the clips that the `coder` and `default`
# profiles have, and restarts the stack that COMPOSE_PROJECT_NAME names. It takes FBX files that are not
# from Mixamo, to see each refused as a made-up one is, and needs `agent-browser`, `bun`, `docker` and
# `jq`.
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
bun "$here/made-up-fbx.ts" "$made"

page() { agent-browser eval "Promise.resolve($1).then(JSON.stringify)" | jq --compact-output "fromjson | $2"; }
# An answer that is an error ends the script with what it says
api() {
  page "fetch('/api/plugins/companions$1', {method: '${2:-GET}'}).then(async (r) => {
    if (!r.ok) throw new Error(r.status + ' ' + (await r.text())); return r.json() })" "${3:-.}"
}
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
  upload "$1"
  check "$(basename "$1") is refused, saying why" \
    "$(holds "$panel.querySelector('[role=alert]')?.textContent.includes('$2')")"
}
use_for() {
  agent-browser click "$1 [role=combobox]" >/dev/null
  until_shows "option \"$2\""
  agent-browser find role option click --name "$2" >/dev/null
}
# Loads the page's half of this script, which must be there before the stage is
follow_forearm() {
  agent-browser eval "$(bun build --no-bundle "$here/clip-check.ts"); undefined" >/dev/null
}
plays_once() {
  agent-browser eval 'clipCheck.start(); undefined' >/dev/null
  button "Play $1"
  check "$1 moves the arms" "$(holds 'clipCheck.away() > 0.5')"
  check 'and they come back' "$(holds 'clipCheck.away() < 0.2')"
  sleep 2
  local moved
  moved=$(page 'clipCheck.stop()' .)
  check "it played once: $moved" "$(jq '.times == 1 and .end < 0.2' <<<"$moved")"
  check 'and nothing jumped' "$(jq '.step < .farthest / 4' <<<"$moved")"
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
  local ids
  for profile in default coder; do
    ids=$(api "/clips/$profile" GET '.[].id' | jq --raw-output .)
    for id in $ids; do
      api "/clips/$profile/$id" DELETE >/dev/null
    done
  done
}

open_webapp
delete_all
follow_forearm
open_companions
pick_profile coder
# An earlier check may have left a turn in hand, and the thinking clip is the one the gesture plays
button 'New conversation'
open_drawer
new_name fold
refuses "$made/text.vrma" 'not a VRM animation'
refuses "$made/large.vrma" '10 MB'
refuses "$made/plain.vrma" 'not a VRM animation'
for other in "$made/other.fbx" "$@"; do
  # Another kind of refusal in between, so that the message seen is this file's own
  refuses "$made/text.vrma" 'not a VRM animation'
  refuses "$(realpath "$other")" 'not a Mixamo animation'
done
check 'and the profile has no clip' "$(is "$(api /clips/coder)" '[]')"

# The idle clip itself swings the forearm by about 0.1 radians, and folding turns it by 1.3.
# Its last pose is as far from the idle one as any, so a cut back to idle would show
upload "$clips/folded-arms.vrma"
check 'the gesture is listed by its name' "$(has_row fold)"
plays_once fold

new_name wave
upload "$made/wave.fbx"
check 'the FBX is listed by its name' "$(has_row wave)"
plays_once wave

use_for .companions-new-clip Talking
upload "$made/wave.fbx"
check 'the FBX is a state'"'"'s clip too' "$(has_row 'the talking clip')"
use_for .companions-new-clip Idle
forget_fetches
upload "$clips/talking.vrma"
check 'the idle clip is listed' "$(has_row 'the idle clip')"
idle=$(clip_of coder idle)
gesture=$(clip_of coder fold)
wave=$(clip_of coder wave)
talking=$(clip_of coder talking)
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
follow_forearm
forget_fetches
open_companions
pick_profile coder
check "after a restart, another browser plays coder's idle clip" "$(plays "/clip-files/$idle")"
check 'which is served whole' "$(is "$(served "$idle")" "$(sha "$clips/talking.vrma")")"
check 'the gesture too' "$(is "$(served "$gesture")" "$(sha "$clips/folded-arms.vrma")")"
check 'and the FBX, as both' \
  "$(is "$(served "$wave") $(served "$talking")" "$(sha "$made/wave.fbx") $(sha "$made/wave.fbx")")"
open_drawer
check 'and is still listed' "$(has_row fold)"
# The idle clip swings the forearm itself here, so only a turn as large as the gesture's counts
agent-browser eval 'clipCheck.start(); undefined' >/dev/null
button 'Play wave'
check 'the FBX still plays' "$(holds 'clipCheck.away() > 1.2')"
agent-browser eval 'clipCheck.stop(); undefined' >/dev/null

check "the idle clip's file is on disk" "$(on_disk "$idle")"
forget_fetches
button 'Delete the idle clip'
check 'deleting it brings the default back' "$(plays /defaults/clips/idle)"
check 'and deletes its file' "$(is "$(on_disk "$idle")" false)"
check "and leaves the gesture's" "$(on_disk "$gesture")"

forget_fetches
use_for "li[aria-label='the talking clip']" Idle
check 'the FBX becomes the idle clip' "$(plays "/clip-files/$talking")"
agent-browser eval 'clipCheck.start(); undefined' >/dev/null
sleep 5
looped=$(page 'clipCheck.stop()' .)
check "and loops: $looped" "$(jq '.times >= 2 and .farthest > 0.5' <<<"$looped")"
delete_all
finish
