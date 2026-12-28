#!/usr/bin/env bash
# hermes-install.sh REPO SUBDIR [install options]: runs `hermes plugins install REPO#SUBDIR` in a
# throwaway container of the dev stack's Hermes image, with no terminal to answer a prompt, then prints
# the verdict of Hermes' security scan on the installed copy. It fails when the install does.
#
#   hermes-install.sh . plugins/companions                      the commits of a local checkout
#   hermes-install.sh owner/repo plugins/companions --ref SHA   a pushed commit
set -euo pipefail

image=$(sed -n 's/^x-hermes-image: &hermes-image //p' "$(dirname "$0")/../../dev-stack/compose.yaml")
repo=$1
subdir=$2
shift 2
mount=()
if [[ -d $repo ]]; then
  bundle=$(mktemp -d)
  trap 'rm -rf "$bundle"' EXIT
  git clone --quiet --bare "$repo" "$bundle/repo.git"
  mount=(--volume "$bundle/repo.git:/src.git:ro")
  repo=file:///src.git
fi

docker run --rm --entrypoint /bin/bash --user 10000:10000 ${mount[@]+"${mount[@]}"} \
  --env GIT_CONFIG_COUNT=1 --env GIT_CONFIG_KEY_0=safe.directory --env GIT_CONFIG_VALUE_0='*' \
  "$image" -c '
  set -euo pipefail
  hermes plugins install "$@" </dev/null 2>&1 | { grep -v "^[[:space:]]*$" || true; }
  installed=$HERMES_HOME/plugins/${1##*/}
  ls -A "$installed"
  cd /opt/hermes
  python3 -c "
import sys
from pathlib import Path
from hermes_cli.plugins_install_scan import scan_plugin, should_allow_plugin_install
result = scan_plugin(Path(sys.argv[1]))
print(\"verdict:\", result.verdict, \"-\", should_allow_plugin_install(result)[1])
" "$installed"' probe "$repo#$subdir" "$@"
