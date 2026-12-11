#!/usr/bin/env bash
# build.sh: bundles wiki-browser's source into the plugin.js the Webapp loads, leaving React and the
# plugin SDK to the host. Hermes installs a plugin by cloning it and runs no build, so the bundle is
# committed; `--check` fails when the committed bundle differs from a fresh build.
#
#   scripts/build.sh [--check]
set -euo pipefail

cd "$(dirname "$0")/.."
bundle=wiki-browser/desktop/plugin.js
out=$bundle
if [[ ${1-} == --check ]]; then
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  out=$tmp/plugin.js
fi
bun build wiki-browser/src/plugin.tsx --outfile "$out" --format esm --target browser \
  --external react --external react/jsx-runtime --external @hermes/plugin-sdk >/dev/null
if [[ $out != "$bundle" ]] && ! cmp -s "$out" "$bundle"; then
  echo "build: $bundle is stale: run \`bun run build\` and commit it" >&2
  exit 1
fi
