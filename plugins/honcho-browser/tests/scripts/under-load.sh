#!/usr/bin/env bash
# Runs the honcho-browser tests beside one CPU-bound process per core, to show a test that only
# passes on a quiet machine. Exits 1 if any run fails.
#
# Usage, from anywhere inside the dev shell: under-load.sh [runs] [processes]
set -euo pipefail

runs=${1:-10}
processes=${2:-$(getconf _NPROCESSORS_ONLN)}
cd "$(dirname "$0")/../../../.."

pids=()
stop_load() {
  if ((${#pids[@]})); then
    kill "${pids[@]}" 2>/dev/null || true
    wait "${pids[@]}" 2>/dev/null || true
  fi
  pids=()
}
trap stop_load EXIT

failed=0
for ((run = 1; run <= runs; run++)); do
  for ((i = 0; i < processes; i++)); do
    # The alarm ends each process within a minute even if this script is killed outright.
    perl -e 'alarm 60; 1 while 1' &
    pids+=($!)
  done
  if output=$(node_modules/.bin/vitest run --project honcho-browser 2>&1); then
    echo "run $run: passed"
  else
    failed=$((failed + 1))
    echo "run $run: FAILED"
    grep -E '^ FAIL ' <<<"$output" | sort -u || tail -n 20 <<<"$output"
  fi
  stop_load
  sleep 5
done

echo "$failed of $runs runs failed"
((failed == 0))
