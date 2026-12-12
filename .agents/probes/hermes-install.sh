#!/usr/bin/env bash
# hermes-install.sh REPO SUBDIR: runs `hermes plugins install file://REPO#SUBDIR` in a throwaway
# Hermes container, as the user Hermes clones with, and lists what it installed. Further
# arguments go to `hermes plugins install` (as --force, past the install scan).
set -euo pipefail
repo=$(realpath "$1")
subdir=$2
shift 2
docker run --rm --entrypoint /bin/bash -v "$repo:/src:ro" -e SUBDIR="$subdir" -e ARGS="$*" \
  nousresearch/hermes-agent:latest -c '
  cp -r /src /tmp/src && chown -R "$(stat -c %U /opt/data)" /tmp/src
  hermes plugins install $ARGS "file:///tmp/src#$SUBDIR" </dev/null 2>&1 | grep -v "^\s*$" | tail -40
  echo "--- installed:"; ls -a "$HERMES_HOME/plugins/${SUBDIR##*/}" 2>&1'
