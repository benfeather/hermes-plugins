# Hermes plugins

Plugins for the [Hermes agent](https://github.com/NousResearch/hermes-agent).

## wiki-browser

`wiki-browser` adds a read-only **Wiki** page to the Hermes Webapp. The page lists the Markdown notes committed to a Git checkout of your wiki and renders them, following `[[wikilinks]]` and relative links between notes. It shows only what is committed on `HEAD`. Drafts, hidden folders such as `.obsidian/`, symlinks, and files other than Markdown stay out of the page.

The plugin finds the wiki the way Hermes' `llm-wiki` skill does: at `$WIKI_PATH`, or at `~/wiki` when `WIKI_PATH` is unset. Set `WIKI_PATH` in `$HERMES_HOME/.env` to point it elsewhere.

When there is no wiki to show, the page explains how to set one up instead. It names the path it looked at, and the fix for each case: no folder at the path, a folder that is not a Git repository, a repository with no commits, or a Git failure.

The plugin has two halves:

- `dashboard/`: the backend, which serves `/api/plugins/wiki-browser/files` and `/api/plugins/wiki-browser/file?path=<note>`.
- `desktop/`: the Webapp page and its sidebar entry, bundled from `src/` by `bun run build`. The bundle is committed, because Hermes runs no build when it installs a plugin.

### Install with Hermes

```sh
hermes plugins install benfeather/hermes-plugins#wiki-browser
```

Then enable `wiki-browser` and restart Hermes, as below.

### Install by hand

1. Copy `wiki-browser/` into `$HERMES_HOME/plugins/`. Leave out `wiki-browser/src/` and `wiki-browser/tests/`.
2. Add `wiki-browser` to `plugins.enabled` in `$HERMES_HOME/config.yaml`.
3. Restart Hermes.

### Install with Nix

The flake exposes the plugin as `packages.<system>.wiki-browser`. Add it to the Hermes NixOS module's `services.hermes-agent.extraPlugins`, and enable `wiki-browser` as above.

The Webapp copies a plugin's `desktop/` folder into `$HERMES_HOME/desktop-plugins/`. From the read-only Nix store, that copy fails ([NousResearch/hermes-agent#167758](https://github.com/NousResearch/hermes-agent/issues/167758)), and each failed copy leaves a staging folder behind. To avoid that, install a copy of the package without `desktop/`, and link `$HERMES_HOME/desktop-plugins/wiki-browser` to the package's `desktop/` folder yourself.

## Development

Install the dependencies, which also installs the pre-commit hook:

```sh
nix develop
bun install
```

Run the gate (format, lint, typecheck, tests with coverage, the fallow audit and the Python checks) in the dev shell:

```sh
bun run check
```

`nix flake check` runs the Nix lint and the Python checks without the dev shell.

To try a plugin in a real Webapp, start the dev stack: Hermes with every plugin here enabled, and a Honcho filled with made-up memory. See [dev-stack/README.md](dev-stack/README.md).

```sh
dev-stack/scripts/up.sh
```

## License

[MIT](LICENSE)
