#!/usr/bin/env bash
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
for manifest in "$repo"/plugins/*/plugin.yaml; do
  [[ -e $manifest ]] && plugins+=("$(basename "$(dirname "$manifest")")")
done

# Plugins the repository no longer has fail every Hermes load, so their dangling links go.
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
    ln -sfn "$repo/plugins/$name" "$home/plugins/$name"
    hermes "$@" plugins enable "$name" >/dev/null
  done
}

# The Webapp skips its "connect a model provider" onboarding when a profile's model is set.
use_mock_model() {
  hermes "$@" config set model.provider custom >/dev/null
  hermes "$@" config set model.base_url "$MOCK_MODEL_URL" >/dev/null
  hermes "$@" config set model.default mock-model >/dev/null
  hermes "$@" config set model.api_key mock-provider-no-key >/dev/null
}

# Neither provider needs a key: Edge's voices are free, and faster-whisper runs in the container.
use_keyless_speech() {
  hermes "$@" config set tts.provider edge >/dev/null
  hermes "$@" config set stt.provider local >/dev/null
  hermes "$@" config set stt.local.model base >/dev/null
}

setup_profile() {
  local home=$1
  shift
  install_plugins "$home" "$@"
  use_mock_model "$@"
  use_keyless_speech "$@"
}

# Each `hermes` call takes seconds, and the profiles share no config, so they are set up together
setup_profile "$HERMES_HOME" &
default_setup=$!
setup_profile "$profile_home" -p "$profile"
wait "$default_setup"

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
