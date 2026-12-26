#!/usr/bin/env bash
# mic-check.sh: checks on a running dev stack that a question spoken between two clicks of the mic is
# sent as Hermes heard it and answered, with the companion's own profile's STT; that the click silences a
# reply being said before the microphone opens, and interrupts its turn; that a silent recording sends
# nothing; and that an STT with no key and a refused microphone each say so. The stack's own TTS makes
# the question, which Chrome plays as its microphone. It gives the stack that COMPOSE_PROJECT_NAME names
# the model of slow-model.sh while it runs, and the mock one after. It needs `agent-browser`, `bun`,
# `curl`, `docker` and `jq`, and finds the stack through HERMES_PORT.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
# shellcheck source-path=SCRIPTDIR source=webapp.sh
source "$here/webapp.sh"

url=http://localhost:${HERMES_PORT:-19120}
hermes=$(docker compose -f "$here/../../../dev-stack/compose.yaml" ps --quiet hermes)
tmp=$(mktemp -d)
broken=
others=
other=$AGENT_BROWSER_SESSION-other
use_stt() { docker exec --user 10000 "$hermes" hermes config set stt.provider "$1" >/dev/null; }
# The trap runs it
# shellcheck disable=SC2329
clean_up() {
  [[ -z $others ]] || kill "$others" 2>/dev/null || true
  agent-browser close >/dev/null 2>&1 || true
  agent-browser --session "$other" close >/dev/null 2>&1 || true
  [[ -z $broken ]] || use_stt local
  "$here/slow-model.sh" --stop
  rm -rf "$tmp"
}
trap clean_up EXIT

page() { agent-browser eval "JSON.stringify($1)" | jq --raw-output fromjson; }
in_container() { docker exec --interactive --user 10000 "$hermes" "$@"; }

# Writes the question, with a second of silence after it, and as much silence alone, as WAV files
make_sounds() {
  local post=(curl --silent --show-error --fail-with-body
    --cookie "$tmp/cookies" --cookie-jar "$tmp/cookies" --header 'Content-Type: application/json' --data)
  "${post[@]}" '{"provider":"basic","username":"dev","password":"dev"}' "$url/auth/password-login" >/dev/null
  "${post[@]}" '{"text":"What is the time in the garden?"}' "$url/api/audio/speak?profile=default" |
    jq --raw-output '.data_url | split(",")[1]' | base64 --decode >"$tmp/spoken"
  in_container sh -c 'cat >/tmp/spoken && ffmpeg -v error -y -i /tmp/spoken -af apad=pad_dur=1 -ar 48000 -ac 1 /tmp/spoken.wav && cat /tmp/spoken.wav' \
    <"$tmp/spoken" >"$tmp/spoken.wav"
  in_container sh -c 'ffmpeg -v error -y -f lavfi -i anullsrc=r=48000:cl=mono -t 4 /tmp/silent.wav && cat /tmp/silent.wav' \
    >"$tmp/silent.wav"
}

# Opens a profile's empty conversation in a fresh browser, launched with Chrome's flags for its microphone
open_page() {
  local profile=$1
  shift
  agent-browser close >/dev/null 2>&1 || true
  AGENT_BROWSER_ARGS=$(printf '%s\n' "$@")
  export AGENT_BROWSER_ARGS
  open_webapp
  agent-browser eval "$(bun build --no-bundle "$here/mic-check.ts"); undefined" >/dev/null
  open_companions
  pick_profile "$profile"
  button 'New conversation'
  agent-browser wait --text 'Nothing said yet.' >/dev/null
}
hear_file() {
  # Chrome's sandbox for sound keeps it from the file on macOS, where it then plays silence
  open_page "$1" --disable-features=AudioServiceSandbox --use-fake-ui-for-media-stream --use-fake-device-for-media-stream \
    "--use-file-for-fake-audio-capture=$2"
}

record() {
  button Speak
  check "$1: the avatar listens while it records" "$(holds "micCheck.state() === 'listening'" 5)"
  sleep 4
  button 'Stop and send'
}
asked="micCheck.entries().some((entry) => /^user: .*time.*garden/i.test(entry))"
answered="micCheck.entries().at(-1)?.startsWith('agent: ')"

# What needs a browser of its own, with the other profile, while the main one runs
other_microphones() {
  AGENT_BROWSER_SESSION=$other
  hear_file coder "$tmp/silent.wav"
  record 'silence'
  check 'a silent recording ends' "$(holds "micCheck.state() === 'idle'" 30)"
  sleep 1
  check 'and sends nothing, with no error' \
    "$(page "micCheck.entries().length === 0 && micCheck.alert() === ''")"

  # A headless browser refuses what it would ask its user
  open_page coder --use-fake-device-for-media-stream
  button Speak
  check 'a refused microphone says so' "$(holds "micCheck.alert().includes('microphone was refused')")"
  page 'micCheck.alert()'
  send_message 'typed instead'
  check 'and the text box still works' "$(holds "micCheck.entries()[0] === 'user: typed instead' && $answered")"
  finish
}

make_sounds
"$here/slow-model.sh"
other_microphones >"$tmp/other.log" 2>&1 &
others=$!

hear_file default "$tmp/spoken.wav"
record 'a question'
heard=$(holds "$asked" 30)
check 'what was said is the message' "$heard"
if [[ $heard != true ]]; then
  echo "the page says: $(page 'micCheck.alert()')" >&2
  finish
fi
page 'micCheck.entries()[0]'
check 'and is answered' "$(holds "$answered")"
check 'the answer is said aloud' "$(holds "micCheck.state() === 'talking'")"
page 'micCheck.log().splice(0)' >/dev/null
button Speak
check 'a click during a spoken reply moves the avatar to listening' \
  "$(holds "micCheck.state() === 'listening'" 5)"
log=$(page 'micCheck.log()' | jq --compact-output .)
check "it falls silent before the microphone opens, and stays so: $log" \
  "$(jq '.[0] == "silence" and index("microphone") > 0 and index("sound") == null' <<<"$log")"
before=$(page 'micCheck.entries().at(-1)')
sleep 2
check 'and the turn has stopped' "$([[ $(page 'micCheck.entries().at(-1)') == "$before" ]] && echo true)"
button 'Stop and send'
check 'the next question is answered' "$(holds "micCheck.entries().filter((entry) =>
  entry.startsWith('user: ')).length === 2 && $answered" 30)"

broken=true
use_stt openai
button 'New conversation'
record 'with no STT'
check 'an STT with no key says so' "$(holds "micCheck.alert().includes('could not be transcribed')")"
page 'micCheck.alert()'
check 'and sends nothing' "$([[ $(page 'micCheck.entries().length') == 0 ]] && echo true)"
pick_profile coder
button 'New conversation'
record 'coder, whose STT works'
check "coder's own STT hears the question" "$(holds "$asked" 30)"
# The turn ends before the model is taken away, which would leave it waiting for hours
check 'and it is answered' "$(holds "$answered" 30)"
use_stt local
broken=

wait "$others" || failed=1
others=
cat "$tmp/other.log"
finish
