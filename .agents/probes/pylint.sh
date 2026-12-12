#!/usr/bin/env bash
# Formats, lints and typechecks the repo's Python in the dev shell.
set -euo pipefail
cd "$(dirname "$0")/../.."
nix develop -c bash -c 'ruff format --no-cache . -q; ruff check --no-cache . && basedpyright --warnings' 2>&1 | grep -vE '^warning: Git tree' | tail -30
