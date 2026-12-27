#!/usr/bin/env bash
# installed-stage.sh SHA: puts the companions plugin of a pushed commit on a running dev stack with
# `hermes plugins install`, in place of the checkout's link in both profiles, restarts Hermes, and runs
# stage-check.sh against that copy. It finds the stack through COMPOSE_PROJECT_NAME and HERMES_PORT.
# Reset the stack afterwards with `dev-stack/scripts/up.sh --reset`: its setup expects the links.
set -euo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
compose() { docker compose --file "$root/dev-stack/compose.yaml" "$@"; }

compose exec -T --user 10000 hermes bash -s "$1" <<'IN'
set -euo pipefail
for profile in default coder; do
  home=$HERMES_HOME
  [[ $profile == default ]] || home+=/profiles/$profile
  if [[ -L $home/plugins/companions ]]; then rm "$home/plugins/companions"; fi
  hermes -p "$profile" plugins install benfeather/hermes-plugins#plugins/companions \
    --ref "$1" --enable </dev/null
  [[ -d $home/plugins/companions && ! -L $home/plugins/companions ]]
done
IN
compose restart hermes
for _ in {1..120}; do
  status=$(curl --silent --output /dev/null --write-out '%{http_code}' "http://localhost:${HERMES_PORT:-19120}/" || true)
  [[ $status != 503 && $status != 000 ]] && break
  sleep 1
done
"$root/plugins/companions/scripts/stage-check.sh"
