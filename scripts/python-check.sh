#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
ruff check --no-cache .
ruff format --check --no-cache .
basedpyright --warnings
for plugin in wiki-browser honcho-browser; do
  (cd "$plugin" && PYTHONPATH=dashboard python -B -m unittest discover --start-directory tests)
done
