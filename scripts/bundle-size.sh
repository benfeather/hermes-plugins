#!/usr/bin/env bash
# bundle-size.sh: fails when honcho-browser's committed bundle is more than half again the size of
# wiki-browser's, the spec's limit on what the Memory page adds to the Webapp's load. The root
# `bundle:check` script runs it, after `build:check` has proved both bundles fresh.
set -euo pipefail

cd "$(dirname "$0")/.."
base=$(wc -c <wiki-browser/desktop/plugin.js)
size=$(wc -c <honcho-browser/desktop/plugin.js)
limit=$((base * 3 / 2))
if ((size > limit)); then
  echo "bundle-size: honcho-browser/desktop/plugin.js is $size bytes, over its limit of $limit (wiki-browser's $base plus 50%)" >&2
  exit 1
fi
