#!/usr/bin/env bash
# start.sh: installs what the solver prototype needs, then serves it. PORT changes its port, and
# MODELS the folder its models come from.
set -euo pipefail
cd "$(dirname "$0")"
# The plugin's own packages first: the page draws with the plugin's three.js, and must not get its own
(cd ../../../.. && bun install --ignore-scripts --frozen-lockfile --silent)
bun install --omit=peer --silent
exec bun server.ts
