#!/usr/bin/env bash
# hermes-setup.sh: prepares the dev stack's Hermes home before the gateway starts. It turns the
# Webapp on, creates the second profile, links every plugin in the repository (a top-level folder
# with a plugin.yaml) into both profiles and enables it there, gives each profile a honcho.json
# host block for the stack's Honcho, gives the profiles the seed's titled Hermes chats, and builds
# the seed's wiki checkout. compose.yaml runs it in the hermes-setup service on every start, so a
# new plugin needs only a restart; each step is idempotent.
#
#   hermes-setup.sh   (inside the Hermes image, as the hermes user, with HERMES_HOME set)
set -euo pipefail

repo=${PLUGINS_REPO:?the repository mount}
profile=${SECOND_PROFILE:?the second profile name}
profile_home=$HERMES_HOME/profiles/$profile

hermes config set webapp.enabled true >/dev/null
hermes config set webapp.host 0.0.0.0 >/dev/null
hermes config set webapp.port 9120 >/dev/null
hermes config set webapp.public_url "$WEBAPP_PUBLIC_URL" >/dev/null
if [[ ! -d $profile_home ]]; then
  hermes profile create "$profile" --no-alias --no-credentials >/dev/null
fi

plugins=()
for manifest in "$repo"/*/plugin.yaml; do
  [[ -e $manifest ]] && plugins+=("$(basename "$(dirname "$manifest")")")
done

# Links the repository's plugins into one profile's home and enables them, dropping the links of
# plugins the repository no longer has, which would fail every load.
install_plugins() {
  local home=$1 name link
  shift
  mkdir -p "$home/plugins"
  for link in "$home"/plugins/*; do
    if [[ -L $link && $(readlink "$link") == "$repo"/* && ! -e $link/plugin.yaml ]]; then
      rm "$link"
    fi
  done
  for name in "${plugins[@]}"; do
    ln -sfn "$repo/$name" "$home/plugins/$name"
    hermes "$@" plugins enable "$name" >/dev/null
  done
}

# Points a profile's model at Honcho's mock provider: chats answer with synthetic text and spend
# nothing, and the Webapp skips its "connect a model provider" onboarding.
use_mock_model() {
  hermes "$@" config set model.provider custom >/dev/null
  hermes "$@" config set model.base_url "$MOCK_MODEL_URL" >/dev/null
  hermes "$@" config set model.default mock-model >/dev/null
  hermes "$@" config set model.api_key mock-provider-no-key >/dev/null
}
install_plugins "$HERMES_HOME"
install_plugins "$profile_home" -p "$profile"
use_mock_model
use_mock_model -p "$profile"

# Writes a profile's honcho.json: one schema-2 host block on the shared workspace, as
# `hermes memory setup honcho` writes it for a self-hosted server with auth off.
write_honcho_json() {
  local home=$1 host=$2 ai_peer=$3
  cat >"$home/honcho.json" <<EOF
{
  "hosts": {
    "$host": {
      "schemaVersion": 2,
      "enabled": true,
      "baseUrl": "$HONCHO_URL",
      "workspace": "$HONCHO_WORKSPACE",
      "peerName": "$HONCHO_USER_PEER",
      "aiPeer": "$ai_peer"
    }
  }
}
EOF
}
write_honcho_json "$HERMES_HOME" hermes hermes
write_honcho_json "$profile_home" "hermes_$profile" "$profile"

# Hermes' own Python, first on the image's PATH, writes the chats through Hermes' store
python3 "$repo/dev-stack/scripts/hermes-chats.py" "$repo/dev-stack/seed/content.json"

# Builds the wiki checkout at WIKI_PATH from the seed's notes: every note committed but draft.md,
# which stays uncommitted. An existing checkout is kept, with whatever was changed in it.
seed_wiki() {
  local wiki=${WIKI_PATH:?the wiki checkout}
  [[ -d $wiki/.git ]] && return
  mkdir -p "$wiki"
  cp -R "$repo/dev-stack/seed/wiki/." "$wiki"
  git -C "$wiki" init --quiet --initial-branch main
  git -C "$wiki" add --all -- . ':!draft.md'
  git -C "$wiki" -c user.name=Hermes -c user.email=hermes@dev-stack.invalid \
    commit --quiet --message 'Seed the dev stack wiki'
}
seed_wiki

echo "hermes-setup: enabled ${plugins[*]:-no plugins} in the default and $profile profiles"
