#!/usr/bin/env bash
# check-all.sh: runs every check of the companions plugin, one after another, on a running dev stack,
# and prints one line for each with its count of claims. It exits non-zero when a check fails or the
# stack is not worth checking. Each check's own output goes to a new folder, whose path it prints.
# With `--doctor` it only says whether the stack is worth checking: Hermes answers, and the page it
# serves is built from this checkout. It finds the stack through HERMES_PORT and COMPOSE_PROJECT_NAME,
# and needs what the checks need: `agent-browser`, `bun`, `docker`, `jq` and the internet.
#
#   dev-stack/scripts/up.sh --reset && plugins/companions/scripts/check-all.sh
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../../.." && pwd)

# In this order: a check that uploads files comes after those that count on the defaults
checks=(stage chat turn approval clarify connect connection speech mic voice spoken-style marker clip upload)

doctor() {
  local status
  status=$(curl --silent --output /dev/null --write-out '%{http_code}' \
    "http://localhost:${HERMES_PORT:-19120}/" || true)
  if [[ $status == 000 || $status == 503 ]]; then
    echo "$0: no Webapp answers on port ${HERMES_PORT:-19120}: run dev-stack/scripts/up.sh" >&2
    return 1
  fi
  if ! "$root/scripts/build.sh" --check; then
    echo "$0: the stack serves a bundle that is not this checkout's source" >&2
    return 1
  fi
  echo "ok: the Webapp answers on port ${HERMES_PORT:-19120}, with this checkout's bundle"
}

doctor
if [[ ${1-} == --doctor ]]; then exit; fi

logs=$(mktemp -d "${TMPDIR:-/tmp}/companions-checks.XXXXXX")
failed=0
for check in "${checks[@]}"; do
  log=$logs/$check-check.log
  if "$here/$check-check.sh" >"$log" 2>&1; then
    echo "ok: $check-check, $(grep --count '^ok' "$log") claims"
  else
    echo "FAILED: $check-check: $(grep --max-count 1 '^FAILED' "$log" || tail -n 1 "$log")" >&2
    failed=1
  fi
done
echo "The checks' output is in $logs"
exit "$failed"
