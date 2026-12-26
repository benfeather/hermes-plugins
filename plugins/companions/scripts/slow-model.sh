#!/usr/bin/env bash
# slow-model.sh: runs slow-model.py beside the dev stack that COMPOSE_PROJECT_NAME names, as the model
# of both its profiles. `--stop` removes it and gives the profiles their mock model back.
set -euo pipefail

cd "$(dirname "$0")/../../.."
project=${COMPOSE_PROJECT_NAME:-hermes-plugins-dev}
model=$project-slow-model
hermes=$(docker compose -f dev-stack/compose.yaml ps --quiet hermes)
if [[ -z $hermes ]]; then
  echo "slow-model: the stack $project is not running" >&2
  exit 1
fi

use_model() {
  docker exec --user 10000 "$hermes" hermes config set model.base_url "$1" >/dev/null &
  docker exec --user 10000 "$hermes" hermes -p coder config set model.base_url "$1" >/dev/null
  wait $!
}

docker rm --force "$model" >/dev/null 2>&1 || true
if [[ ${1-} == --stop ]]; then
  use_model http://honcho-mock:8000/v1
  exit
fi
image=$(docker inspect --format '{{.Image}}' "$hermes")
docker run --detach --name "$model" --network "${project}_default" --entrypoint python3 \
  --volume "$PWD/plugins/companions/scripts:/scripts:ro" "$image" /scripts/slow-model.py >/dev/null
use_model "http://$model:8000/v1"
