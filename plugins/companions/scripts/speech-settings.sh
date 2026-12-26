# shellcheck shell=bash
# speech-settings.sh: sourced after webapp.sh by the checks of the settings drawer's speech sections, to
# drive them and to find the stack's Hermes container, through COMPOSE_PROJECT_NAME. It needs `docker`.
hermes=$(docker compose -f "$(dirname "${BASH_SOURCE[0]}")/../../../dev-stack/compose.yaml" ps --quiet hermes)

page() { agent-browser eval "JSON.stringify($1)" | jq --raw-output fromjson; }
is() { if [[ $1 == "$2" ]]; then echo true; else echo "false: $1, not $2"; fi; }

# Leaves both profiles with Hermes' configured voice, and without spoken-style replies
forget_speech_settings() {
  agent-browser eval "Promise.all(['default', 'coder'].flatMap((profile) => [
      ['voice', {provider: 'edge', voice: null}], ['spoken-style', {on: false}],
    ].map(([setting, body]) => fetch('/api/plugins/companions/speech-settings/' + profile + '/' + setting,
      {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)})
    ))).then(() => true)" >/dev/null
}

hermes_files() {
  docker exec "$hermes" sh -c 'cd /opt/data && sha256sum config.yaml SOUL.md \
    profiles/coder/config.yaml profiles/coder/SOUL.md'
}

# The Webapp's list gives the focus back to the picker a moment after it closes, which would take it from
# a message that is being typed
switch_to() {
  pick_profile "$1"
  if [[ $(holds "document.activeElement.matches('.companions-picker [role=combobox][aria-expanded=false]')" 5) != true ]]; then
    echo "$0: the list of profiles stayed open" >&2
    exit 1
  fi
}

open_drawer() {
  if [[ $(page 'document.querySelector(".companions-settings") !== null') != true ]]; then
    button 'Companion settings'
  fi
  agent-browser wait '.companions-switch input' >/dev/null
}
