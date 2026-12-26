# Dev stack

A Docker test stack for every plugin in this repository: Hermes serving the Webapp, with a self-hosted Honcho filled with made-up memory. It needs Docker with Compose v2.

| Service        | What it runs                                                                                    |
| -------------- | ----------------------------------------------------------------------------------------------- |
| `hermes`       | The Hermes gateway and its Webapp, on <http://localhost:19120>                                  |
| `hermes-setup` | A one-shot that links and enables the plugins and writes each profile's config, before `hermes` |
| `honcho`       | The Honcho API with auth off, on <http://localhost:18000/v3>                                    |
| `honcho-db`    | Honcho's Postgres, restored from `seed/honcho.sql.gz` on first start                            |
| `honcho-mock`  | Honcho's deterministic mock model provider, so nothing in the stack calls a paid model          |

## Start the stack

```sh
dev-stack/scripts/up.sh
```

The script waits until the Webapp answers, then prints its URL. Sign in as `dev` with the password `dev`.

Each plugin's Webapp page is off until you turn it on, once per browser: open **Hermes Market › Installed** and turn on the plugin. Hermes keeps that choice in the browser, not on the server.

## Run two stacks side by side

Each stack needs its own Compose project name and its own ports. Three environment variables set them:

| Variable               | Default              | What it sets                                   |
| ---------------------- | -------------------- | ---------------------------------------------- |
| `COMPOSE_PROJECT_NAME` | `hermes-plugins-dev` | The name of the stack's containers and volumes |
| `HERMES_PORT`          | `19120`              | The Webapp's port on this machine              |
| `HONCHO_PORT`          | `18000`              | The Honcho API's port on this machine          |

Export all three in the shell that you use for the second stack:

```sh
export COMPOSE_PROJECT_NAME=hermes-plugins-two HERMES_PORT=19220 HONCHO_PORT=18100
dev-stack/scripts/up.sh
```

Every command on this page, and `speed-check.py`, then acts on that stack. In a shell without the variables, the same commands act on the default stack, and `--reset` deletes that stack's volumes.

Browser cookies ignore the port, so a sign-in to one stack at `localhost` ends the sign-in to the other. To use both in one browser, open the second stack at `http://127.0.0.1:19220`.

## What the stack sets up

- **Plugins.** Every folder in `plugins/` with a `plugin.yaml` is linked into Hermes and enabled. The repository is mounted read-only: a change to a plugin's page shows after a page reload. A new plugin, or a change to a plugin's backend, needs `dev-stack/scripts/up.sh --restart`.
- **Profiles.** Two Hermes profiles, `default` and `coder`, share the Honcho workspace `hermes`. Each has a `honcho.json` host block (`hosts.hermes` and `hosts.hermes_coder`) that points at the stack's Honcho, so plugins read their config as they do in a real install.
- **Model.** Both profiles use Honcho's mock provider as their model. Chats work, but replies are synthetic text.
- **Speech.** Both profiles speak with Hermes' `edge` provider, and transcribe with its `local` provider: faster-whisper's `base` model, on the container's CPU. Neither needs a key, but both need the internet. `edge` sends the text to Microsoft's service. `local` downloads its model from Hugging Face on the first transcription after a reset, which makes that call slower, and works offline after it.
- **Memory.** The user peer `sam` and the AI peers `hermes` and `coder` have 8 sessions with their messages and summaries, peer cards, 44 conclusions at every level with their premises and cited messages, and 7 dream runs.
- **Chats.** Each seeded session with a `title` in `seed/content.json` has a Hermes chat of that title under the same session ID, in the profile its AI peer names (`hermes` is `default`). One session has none, as a chat from another machine would. `hermes-setup` writes them through Hermes' own store on each start, skipping chats already there.
- **Wiki.** A Git checkout at `/opt/data/wiki`, in the Hermes home's volume, which Hermes gets as `WIKI_PATH`. `hermes-setup` builds it from `seed/wiki/` on a fresh home: it commits every note but `draft.md`, which stays uncommitted. The notes have folders, `[[wikilinks]]` and relative links, a note in the hidden folder `.obsidian/`, and a non-Markdown file, `assets/peers.csv`. A page that reads committed Markdown, as wiki-browser does, skips the draft, the hidden folder and the CSV. An existing checkout is kept, with your changes, until `--reset`.

## Check speech

```sh
dev-stack/scripts/speech-check.sh
```

The script speaks a sentence through `POST /api/audio/speak`, sends the audio to `POST /api/audio/transcribe`, and prints the transcript for each profile. It exits non-zero when a call fails or the transcript lacks the spoken words.

## Reset the stack

```sh
dev-stack/scripts/up.sh --reset
```

`--reset` deletes the stack's volumes before it starts: Honcho returns to the seed, and Hermes to a fresh home. Stop the stack without losing data with `docker compose -f dev-stack/compose.yaml down`.

## Change the seed

The seed's memory is in `seed/content.json`. Keep it to the shapes Honcho makes: an explicit conclusion cites messages from its own session, and a deductive, inductive or contradiction conclusion rests on other conclusions and is created by one of the dream runs. To change the seed, edit that file, then regenerate the dump and commit both:

```sh
dev-stack/scripts/seed.py
dev-stack/scripts/up.sh --reset
```

The wiki's notes are in `seed/wiki/`, and need no dump: `dev-stack/scripts/up.sh --reset` rebuilds the checkout from them.

A session's `title` belongs to Hermes, not Honcho, so a title change needs no new dump: `dev-stack/scripts/up.sh --reset` writes it.

`seed.py` runs a throwaway Honcho beside a running stack, so the stack keeps its data until the reset. It writes the content through Honcho's API, then writes what the API cannot set with `seed/complete.sql`: conclusion levels, premises and cited messages, session summaries and dream runs. These are stored as Honcho's deriver, summarizer and dreamer store them, so no model generates them and the seed costs nothing.
