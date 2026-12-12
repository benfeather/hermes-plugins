#!/usr/bin/env bash
# Runs honcho-browser's Python tests in the dev shell: pytest.sh [unittest names...]
set -euo pipefail
cd "$(dirname "$0")/../../honcho-browser"
if [ $# -eq 0 ]; then set -- discover --start-directory tests; fi
nix develop .. -c env PYTHONPATH=dashboard python -B -m unittest "$@" 2>&1 | grep -vE '^warning: Git tree' | tail -40
