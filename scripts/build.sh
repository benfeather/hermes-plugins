#!/usr/bin/env bash
# Hermes installs a plugin by cloning it and runs no build, so the bundles are committed.
set -euo pipefail

cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
stale=0
for plugin in plugins/*/; do
  plugin=${plugin%/}
  bundle=$plugin/desktop/plugin.js
  out=$bundle
  [[ ${1-} == --check ]] && out=$tmp/${plugin##*/}.js
  bun build "$plugin/src/plugin.tsx" --outfile "$out" --format esm --target browser \
    --external react --external react/jsx-runtime --external @hermes/plugin-sdk >/dev/null
  if [[ $out != "$bundle" ]] && ! cmp -s "$out" "$bundle"; then
    echo "build: $bundle is stale: run \`bun run build\` and commit it" >&2
    stale=1
  fi
done
exit "$stale"
