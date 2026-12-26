#!/usr/bin/env bash
# speech-check.sh: speaks a sentence through the running stack's Webapp, transcribes the audio it
# gets back, and fails unless the transcript holds the sentence's words, in each profile.
set -euo pipefail

url=http://localhost:${HERMES_PORT:-19120}
cookies=$(mktemp)
trap 'rm -f "$cookies"' EXIT

post() {
  curl --silent --show-error --fail-with-body --cookie "$cookies" --cookie-jar "$cookies" \
    --header 'Content-Type: application/json' --data @- "$url$1"
}

fail() {
  echo "speech-check: $1" >&2
  exit 1
}

post /auth/password-login >/dev/null <<<'{"provider":"basic","username":"dev","password":"dev"}'

for profile in default coder; do
  # The answer's `data_url` is the field that the transcribe route reads
  spoken=$(post "/api/audio/speak?profile=$profile" <<<'{"text":"The garden is full of yellow flowers."}') ||
    fail "$profile: speak failed: $spoken"
  heard=$(post "/api/audio/transcribe?profile=$profile" <<<"$spoken") ||
    fail "$profile: transcribe failed: $heard"
  grep --quiet --ignore-case 'yellow flowers' <<<"$heard" ||
    fail "$profile: the transcript lacks the spoken words: $heard"
  echo "$profile: $heard"
done
