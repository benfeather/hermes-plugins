#!/usr/bin/env bash
# up.sh: starts the dev stack, waits until the Webapp answers, and prints its URL and sign-in.
# A first start restores Honcho from seed/honcho.sql.gz. --restart reruns Hermes' setup and restarts
# it, to load a new plugin or a changed backend. --reset deletes the stack's volumes first, so
# Honcho returns to the seed and Hermes to a fresh home.
#
#   dev-stack/scripts/up.sh [--restart | --reset]
set -euo pipefail

cd "$(dirname "$0")/.."
port=${HERMES_PORT:-19120}
honcho_port=${HONCHO_PORT:-18000}

case ${1-} in
  --reset) docker compose down --volumes --remove-orphans ;;
  --restart) docker compose rm --stop --force hermes-setup hermes ;;
  '') ;;
  *)
    echo "usage: $0 [--restart | --reset]" >&2
    exit 2
    ;;
esac

docker compose up --detach --wait --quiet-pull

# The gateway answers 503 while it starts, for up to a minute after its container is up.
for _ in {1..120}; do
  status=$(curl --silent --output /dev/null --write-out '%{http_code}' "http://localhost:$port/" || true)
  [[ $status != 503 && $status != 000 ]] && break
  sleep 1
done
if [[ $status == 503 || $status == 000 ]]; then
  echo "up: the Webapp did not answer on port $port: see \`docker compose logs hermes\`" >&2
  exit 1
fi

cat <<EOF

Hermes Webapp: http://localhost:$port  (sign in as dev / dev)
Honcho API:    http://localhost:$honcho_port/v3
Each browser turns a plugin on once, under Hermes Market › Installed.
EOF
