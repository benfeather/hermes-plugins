#!/usr/bin/env bash
# probe.sh <model.vrm>...: measures both variants on each model, in headless Chrome. The page must be running.
set -euo pipefail
cd "$(dirname "$0")"
export AGENT_BROWSER_SESSION=${AGENT_BROWSER_SESSION:-solver-probe}
for model in "$@"; do
  agent-browser --args "--enable-unsafe-webgpu" open "http://127.0.0.1:${PORT:-19250}/?variant=B&model=$model" >/dev/null
  agent-browser wait --fn 'Object.keys(window.solver?.avatars() ?? {}).length === 2' >/dev/null
  agent-browser eval --stdin <probe.js | python3 -c 'import json,sys; print(json.loads(sys.stdin.read()))'
done
