#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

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

port=$(docker compose port hermes 9120)
port=${port##*:}
honcho_port=$(docker compose port honcho 8000)
honcho_port=${honcho_port##*:}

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
