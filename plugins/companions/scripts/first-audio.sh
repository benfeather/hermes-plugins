#!/usr/bin/env bash
# first-audio.sh: times how soon the companion of a running dev stack is heard. It sends a message from
# the Companions page, prints the time from the send to the first sound and to the end of the reply, and
# fails unless the sound came first:
#
#   HERMES_PORT=19120 plugins/companions/scripts/first-audio.sh
#   first audio 2312 ms after the send, reply complete after 5120 ms
#
# It gives the stack that COMPOSE_PROJECT_NAME names the model of slow-model.sh while it runs, and the
# mock one after. It needs `agent-browser`, `bun`, `docker` and `jq`.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
# shellcheck source-path=SCRIPTDIR source=webapp.sh
source "$here/webapp.sh"

page() { agent-browser eval "JSON.stringify($1)" | jq --raw-output "fromjson | $2"; }

trap 'agent-browser close >/dev/null 2>&1 || true; "$here/slow-model.sh" --stop' EXIT
"$here/slow-model.sh"
open_webapp
agent-browser eval "$(bun build --no-bundle "$here/speech-check.ts"); undefined" >/dev/null
open_companions
button 'New conversation'
send_message 'hello'
if [[ $(holds 'speechCheck.times().firstAudio !== null && speechCheck.times().complete !== null') != true ]]; then
  echo "first-audio: no sound or no reply: $(page 'speechCheck.times()' tostring)" >&2
  exit 1
fi
page 'speechCheck.times()' \
  '"first audio \(.firstAudio) ms after the send, reply complete after \(.complete) ms"'
if [[ $(page 'speechCheck.times()' '.firstAudio < .complete') != true ]]; then
  echo 'first-audio: the speech started only after the reply was complete' >&2
  exit 1
fi
