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
hermes plugins install benfeather/hermes-plugins#plugins/wiki-browser
```

Then enable `wiki-browser`, restart Hermes and turn on the page, as below.

### Install by hand

1. Copy `plugins/wiki-browser/` into `$HERMES_HOME/plugins/`. Keep only its `plugin.yaml`, `__init__.py`, `dashboard/` and `desktop/`.
2. Add `wiki-browser` to `plugins.enabled` in `$HERMES_HOME/config.yaml`.
3. Restart Hermes.

### Install with Nix

The flake exposes the plugin as `packages.<system>.wiki-browser`. Add it to the Hermes NixOS module's `services.hermes-agent.extraPlugins`, and enable `wiki-browser` as above.

The Webapp copies a plugin's `desktop/` folder into `$HERMES_HOME/desktop-plugins/`. From the read-only Nix store, that copy fails ([NousResearch/hermes-agent#167758](https://github.com/NousResearch/hermes-agent/issues/167758)), and each failed copy leaves a staging folder behind. To avoid that, install a copy of the package without `desktop/`, and link `$HERMES_HOME/desktop-plugins/wiki-browser` to the package's `desktop/` folder yourself.

### Turn on the page

The Webapp ships each installed package's page turned off, which overrides the plugin's own `defaultEnabled`. Turn the page on once per browser: open **Hermes Market › Installed** and turn on `wiki-browser`. Hermes keeps that choice in the browser, not on the server.

## honcho-browser

`honcho-browser` adds a **Memory** page to the Hermes Webapp, for browsing the [Honcho](https://honcho.dev) memory behind Hermes. A scope bar picks the workspace and the peer, and five tabs show what Honcho holds about that peer:

- **Profile:** the peer's card and its representation.
- **Sessions:** the peer's sessions, newest first, with each one's summaries, members and messages.
- **Conclusions:** the conclusions about the peer, or made by it, with each one's level, premises and source messages.
- **Dreams:** the dream runs, with the conclusions each created, their premises, and the ones it removed.
- **Search:** the peer's messages that match a query, in a table that opens each message in its session.

The page is strictly read-only. It never writes to Honcho, never starts a dream or other LLM work, and never polls. A view you have opened stays cached until you press refresh. Honcho's API key stays on the server: the page talks only to the plugin's own backend.

**The one paid call:** a message search costs Honcho one embedding per query. The Search tab sends a query only when you press Enter, never as you type or change a filter: after a filter change, the results stay, marked as out of date, until you press Enter again.

### Where the config comes from

The plugin needs no setup of its own. On every request, it reads the Honcho config that Hermes' own Honcho plugin uses: each profile's `honcho.json`, at `$HERMES_HOME/honcho.json` for the default profile and at `$HERMES_HOME/profiles/<name>/honcho.json` for each named profile.

- **Environment:** each profile's own `.env`, beside its `honcho.json`. The default profile also sees the backend's process environment, which its `.env` overrides; a named profile sees only its `.env`.
- **Host block:** `hosts.<host>`, where `<host>` is the profile's `HERMES_HONCHO_HOST` when it is set, else the file's `defaultHost` (or `hermes`) for the default profile and `hermes_<profile>` for a named one. A named profile with an empty or missing block falls back to its legacy `hermes.<profile>` block. A profile with no block is left out, unless its environment sets `HONCHO_API_KEY`, `HONCHO_BASE_URL` or `HONCHO_URL`.
- **Server:** the block's `baseUrl`, else `HONCHO_BASE_URL`, else `HONCHO_URL`, else `https://api.honcho.dev`. A trailing `/v3` is ignored.
- **Key:** the block's `apiKey`, else `HONCHO_API_KEY`. With no key, requests go without auth, for a self-hosted Honcho with auth off.
- **Workspace and peer:** the block's `workspace`, else the host name, and its `peerName` as the default peer.

Profiles that share a server and workspace appear as one workspace, named after them all. The plugin never refreshes an OAuth token: when Honcho rejects the key, the page says "Honcho credentials expired; use Hermes to refresh."

The plugin has two halves, as wiki-browser does:

- `dashboard/`: the backend, which serves its read-only API under `/api/plugins/honcho-browser/`. It calls only an allowlist of Honcho's list and read endpoints, plus message search.
- `desktop/`: the Webapp page and its sidebar entry, bundled from `src/` by `bun run build` and committed.

### Install with Hermes

```sh
hermes plugins install benfeather/hermes-plugins#plugins/honcho-browser
```

Then enable `honcho-browser`, restart Hermes and turn on the page, as below.

### Install by hand

1. Copy `plugins/honcho-browser/` into `$HERMES_HOME/plugins/`. Keep only its `plugin.yaml`, `__init__.py`, `dashboard/` and `desktop/`.
2. Add `honcho-browser` to `plugins.enabled` in `$HERMES_HOME/config.yaml`.
3. Restart Hermes.

### Install with Nix

The flake exposes the plugin as `packages.<system>.honcho-browser`. Add it to the Hermes NixOS module's `services.hermes-agent.extraPlugins`, and enable `honcho-browser` as above.

As with wiki-browser, the Webapp's copy of `desktop/` fails from the Nix store ([NousResearch/hermes-agent#167758](https://github.com/NousResearch/hermes-agent/issues/167758)). Install a copy of the package without `desktop/`, and link `$HERMES_HOME/desktop-plugins/honcho-browser` to the package's `desktop/` folder yourself.

### Turn on the page

Turn the page on once per browser under **Hermes Market › Installed**, as for wiki-browser: the Webapp ships the page off, which overrides `defaultEnabled`.

### Reloading

The Webapp sends a full reload of a plugin's page to its home, `#/`. Open **Memory** again and it restores the last view you had in that browser: the workspace, peer, tab, filters and selected item. A link to a Memory view, with its view in the URL, opens that view instead.

### Check its speed

`plugins/honcho-browser/scripts/speed-check.py` times the plugin's routes on a running Webapp. It runs each route five times and judges the slowest run: a list (`/sessions`, `/conclusions`, `/dreams`) must answer within 300 ms, and a detail (`/session`, `/conclusion`, `/dream`, each opening its list's first item) within 200 ms. It prints each route's time and exits non-zero on a miss. It needs a running dev stack, so the gate doesn't run it.

The backend sits behind the Webapp's sign-in. The script signs in as the browser's login form does, by posting the user and password to `/auth/password-login` with the `basic` provider, and sends the session cookie it gets back on each request. It defaults to the dev stack's Webapp at `http://localhost:$HERMES_PORT` (19120 when unset) and its user `dev` with password `dev`:

```sh
dev-stack/scripts/up.sh
plugins/honcho-browser/scripts/speed-check.py
```

Pass `--url`, `--user` and `--password` to check another Webapp.

## Development

The repository is a Bun workspace. Each plugin lives in `plugins/<name>/`, and `packages/ui/` (`@hermes-plugins/ui`) holds what the plugins share: the declaration of the Webapp's plugin SDK (`@hermes-plugins/ui/sdk`) and its stand-in for tests (`@hermes-plugins/ui/testing`). The library ships as TypeScript source, and each plugin's bundle inlines what it uses.

Install the dependencies, which also installs the pre-commit hook:

```sh
nix develop
bun install
```

Run the gate (format, lint, typecheck, tests with coverage, the bundles' freshness, the fallow audit and the Python checks) in the dev shell:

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
