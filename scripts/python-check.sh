#!/usr/bin/env bash
# python-check.sh: lints, type-checks and tests the plugins' Python backends. Needs ruff,
# basedpyright and the backends' Python on PATH, as the flake's dev shell and its python check give
# them. The root `python` script runs it.
set -euo pipefail

cd "$(dirname "$0")/.."
ruff check --no-cache .
ruff format --check --no-cache .
basedpyright --warnings
for plugin in wiki-browser honcho-browser; do
  (cd "$plugin" && PYTHONPATH=dashboard python -B -m unittest discover --start-directory tests)
done
