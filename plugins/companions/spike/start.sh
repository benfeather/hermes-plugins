#!/usr/bin/env bash
# Restarts the stack named by the environment with the slow fake model and a local VRM in place.
# usage: start.sh <model.vrm>
set -euo pipefail
cd "$(dirname "$0")/../../.."
name=${COMPOSE_PROJECT_NAME:?}
dev-stack/scripts/up.sh --restart
docker rm -f "$name-fake-model" >/dev/null 2>&1 || true
docker run -d --name "$name-fake-model" --network "${name}_default" --entrypoint python3 \
  -v "$PWD/plugins/companions/spike:/spike:ro" "$(docker compose -f dev-stack/compose.yaml images -q hermes)" -u /spike/fake-model.py >/dev/null
hermes=$(docker compose -f dev-stack/compose.yaml ps -q hermes)
docker exec -u 10000 "$hermes" mkdir -p /opt/data/plugin-data/companions
docker exec -i -u 10000 "$hermes" sh -c 'cat > /opt/data/plugin-data/companions/model.vrm' <"$1"
docker exec -u 10000 "$hermes" hermes config set model.base_url "http://$name-fake-model:8000/v1" >/dev/null &
docker exec -u 10000 "$hermes" hermes -p coder config set model.base_url "http://$name-fake-model:8000/v1" >/dev/null
wait
