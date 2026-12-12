#!/usr/bin/env bash
# Typechecks the root's own files, then each workspace package against its own tsconfig.
set -euo pipefail

cd "$(dirname "$0")/.."
tsc --noEmit
for project in plugins/*/tsconfig.json packages/*/tsconfig.json; do
  tsc --noEmit -p "$project"
done
