#!/usr/bin/env bash
# Formats, lints and typechecks the TypeScript; with args, also runs those vitest files.
set -euo pipefail
cd "$(dirname "$0")/../.."
nix develop -c bash -c 'bun run fmt:fix >/dev/null && bunx oxlint 2>&1 | tail -15 && bun run typecheck 2>&1 | tail -20' 2>&1 | grep -v "Git tree"
if [ $# -gt 0 ]; then
  nix develop -c bunx vitest run "$@" 2>&1 | grep -E "×|FAIL|Tests |Error" | head -30
fi
