#!/usr/bin/env bash
# Hermes installs a plugin by cloning it and runs no build, so the bundles are committed.
set -euo pipefail

cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
stale=0
for entry in plugins/*/src/plugin.tsx; do
  plugin=${entry%/src/plugin.tsx}
  bundle=$plugin/desktop/plugin.js
  notices=$plugin/desktop/THIRD-PARTY-LICENSES.txt
  out=$bundle
  notices_out=$notices
  if [[ ${1-} == --check ]]; then
    out=$tmp/${plugin##*/}.js
    notices_out=$tmp/${plugin##*/}.txt
  fi
  bun build "$plugin/src/plugin.tsx" --outfile "$out" --metafile="$tmp/meta.json" --format esm --target browser \
    --external react --external react/jsx-runtime --external @hermes/plugin-sdk >/dev/null
  scripts/third-party-licenses.py "$tmp/meta.json" "$notices_out"
  if [[ ${1-} != --check ]]; then continue; fi
  if ! cmp -s "$out" "$bundle"; then
    echo "build: $bundle is stale: run \`bun run build\` and commit it" >&2
    stale=1
  fi
  if [[ -e $notices || -e $notices_out ]] && ! cmp -s "$notices_out" "$notices"; then
    echo "build: $notices is stale or missing: run \`bun run build\` and commit it" >&2
    stale=1
  fi
done
exit "$stale"
