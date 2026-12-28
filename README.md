# Hermes plugins

Plugins for the [Hermes agent](https://github.com/NousResearch/hermes-agent).

## edge-tts-stream

Edge TTS Stream provides live speech and audio files. It needs Python 3.11 or newer, `edge-tts` and PyAV (`av`) in Hermes' Python environment, plus FFmpeg on the host for WAV and Ogg/Opus. Speech and preview text go to Microsoft's online Edge service.

```sh
hermes plugins install benfeather/hermes-plugins#plugins/edge-tts-stream --no-enable
hermes plugins enable edge-tts-stream
hermes config set tts.provider edge-tts-stream
hermes config set tts.streaming.provider edge-tts-stream
```

Restart Hermes and open **Settings → Plugins → Edge TTS Stream**. Select a profile with the plugin enabled. Choose a language and voice, adjust speed, pitch and volume, then preview before saving. Administrator-managed fields are read-only. Changes apply to the next speech request.

**Auto** uses MP3 for ordinary files and Ogg/Opus for Discord and other voice messages. You can also select MP3, WAV or Ogg/Opus for files. Hermes may convert attachments to meet a messaging platform's requirements. Live playback always uses 24 kHz mono PCM.

The same settings are available in the profile config. To keep another provider for files, set only `tts.streaming.provider`.

```yaml
tts:
  provider: edge-tts-stream
  streaming:
    provider: edge-tts-stream
plugins:
  entries:
    edge-tts-stream:
      settings:
        voice: en-IE-EmilyNeural
        rate: '+10%'
        pitch: '+15Hz'
        volume: '+0%'
        output_format: auto
```

## opus-loader

Loads libopus for Discord voice where Hermes logs `Opus codec not found`, as in a NixOS service. It needs `discord.py` in Hermes' Python environment and libopus on the host.

```sh
hermes plugins install benfeather/hermes-plugins#plugins/opus-loader --no-enable
hermes plugins enable opus-loader
```

On NixOS, use this flake's `opus-loader` package, which brings libopus and its path. An installed copy only finds a library the dynamic loader can.

## wiki-browser

`wiki-browser` adds a read-only **Wiki** page to the Hermes Webapp. The page lists the Markdown notes committed to a Git checkout of your wiki and renders them, following `[[wikilinks]]` and relative links between notes. It shows only what is committed on `HEAD`. Drafts, hidden folders such as `.obsidian/`, symlinks, and files other than Markdown stay out of the page.

The plugin finds the wiki the way Hermes' `llm-wiki` skill does: at `$WIKI_PATH`, or at `~/wiki` when `WIKI_PATH` is unset. Set `WIKI_PATH` in `$HERMES_HOME/.env` to point it elsewhere.

When there is no wiki to show, the page explains how to set one up instead. It names the path it looked at, and the fix for each case: no folder at the path, a folder that is not a Git repository, a repository with no commits, or a Git failure.

The plugin has two halves:

- `dashboard/`: the backend, which serves `/api/plugins/wiki-browser/files` and `/api/plugins/wiki-browser/file?path=<note>`.
- `desktop/`: the Webapp page and its sidebar entry, bundled from `src/` by `bun run build`. The bundle is committed, because Hermes runs no build when it installs a plugin.

### Install with Hermes

```sh
hermes plugins install benfeather/hermes-plugins#plugins/wiki-browser --no-enable
hermes plugins enable wiki-browser
```

Then restart Hermes and turn on the page, as below.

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
hermes plugins install benfeather/hermes-plugins#plugins/honcho-browser --no-enable
hermes plugins enable honcho-browser
```

Then restart Hermes and turn on the page, as below.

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

## companions

`companions` adds a **Companions** page to the Hermes Webapp: each Hermes profile gets a 3D avatar that you talk to, and that says its replies aloud. You type, or press the microphone button and speak. The avatar moves its mouth with what it says, and changes how it stands as it listens, thinks and talks.

The chat is an ordinary Hermes session of the profile you pick, with that profile's soul, tools, skills and memory, so you can go on with it in the normal chat. The gear button opens the settings of the selected profile's companion. A companion that you have not set up uses a default avatar and default clips.

The plugin has three parts:

- `__init__.py`: what runs inside a session. It adds the companion's section to the system prompt, and takes the markers out of the stored replies.
- `dashboard/`: the backend, which serves the settings, the uploads and the speech under `/api/plugins/companions/`, and holds the default avatar and clips.
- `desktop/`: the Webapp page and its sidebar entry, bundled from `src/` by `bun run build` and committed.

### Install with Hermes

```sh
hermes plugins install benfeather/hermes-plugins#plugins/companions --no-enable
hermes plugins enable companions
```

Then restart Hermes and turn on the page, as below.

### Install by hand

1. Copy `plugins/companions/` into `$HERMES_HOME/plugins/`. Keep only its `plugin.yaml`, `__init__.py`, `dashboard/` and `desktop/`.
2. Add `companions` to `plugins.enabled` in `$HERMES_HOME/config.yaml`.
3. Restart Hermes.

### Install with Nix

The flake exposes the plugin as `packages.<system>.companions`. Add it to the Hermes NixOS module's `services.hermes-agent.extraPlugins`, and enable `companions` as above.

As with wiki-browser, the Webapp's copy of `desktop/` fails from the Nix store ([NousResearch/hermes-agent#167758](https://github.com/NousResearch/hermes-agent/issues/167758)). Install a copy of the package without `desktop/`, and link `$HERMES_HOME/desktop-plugins/companions` to the package's `desktop/` folder yourself.

### Turn on the page

Turn the page on once per browser under **Hermes Market › Installed**, as for wiki-browser: the Webapp ships the page off, which overrides `defaultEnabled`.

### Set up speech

The plugin has no speech setup and no keys of its own. It uses what each profile's Hermes config names:

- **To speak**, the companion uses the profile's text-to-speech provider, `tts.provider`.
- **To hear you**, the microphone button uses the profile's speech-to-text provider, `stt.provider`.

Set both up as you do for Hermes itself. When the voice fails, the page says so and shows the reply as text. When a recording cannot be transcribed, the page says so, and you can type instead.

### Pick a voice

The companion speaks with the text-to-speech provider that its profile's Hermes config names. **Voice** in the settings picks another of that provider's voices for the companion alone. The plugin never writes to Hermes' config. Leave the field empty to use the voice that Hermes is configured with. **Preview voice** says one sentence in the chosen voice, and sends nothing to the agent.

- **Listed voices:** the field suggests the voices of Edge, of your ElevenLabs account, and of a provider plugin that lists its own. For any other provider, type the voice's ID.
- **Per provider:** a voice belongs to the provider it was picked for. After you change the profile's provider, the field is empty until you pick a voice there.
- **No choice:** NeuTTS copies a recording that Hermes' config names, and a command provider without `{voice}` in its command always speaks in one voice. The settings then say so in place of the field.
- **After a Hermes update:** Hermes has no public way to pick a voice for one call, so the plugin uses private parts of it. When an update changes them, the companion speaks in the configured voice, and the settings say so.

### Upload your own avatar, backdrop and clips

Each profile's companion has its own files, which you upload in the settings:

| Upload   | Files                                                  | Largest size |
| -------- | ------------------------------------------------------ | ------------ |
| Avatar   | VRM 0.x or 1.0 (`.vrm`)                                | 100 MB       |
| Backdrop | PNG, JPEG or WebP                                      | 20 MB        |
| Clip     | VRM Animation (`.vrma`), or a Mixamo download (`.fbx`) | 10 MB        |

A clip replaces the default one of a state (idle, listening, thinking or talking), or adds a [gesture](#gestures). No other `.fbx` file works. The page refuses a file that it cannot use, and says why.

For an uploaded avatar, the settings show the author and the licence terms that the file states. To return to a default, reset the avatar or the backdrop, or delete the clip. The plugin then deletes your file.

### Ask for spoken-style replies

**Ask for spoken-style replies** adds a part to the companion's section of the system prompt that asks for natural spoken English, without Markdown, lists or code. It is off by default. Hermes writes a session's system prompt once, so a change applies from the next conversation. Only sessions that the Companions page creates get the section: a normal chat, or a subagent, never does.

The section is added by the profile that the session runs in, so install and enable `companions` in each profile whose companion should have it. For the `coder` profile, run both commands of [Install with Hermes](#install-with-hermes-2) as `hermes -p coder`.

### Emotions

The avatar's face shows how a sentence is meant. The companion's section of the system prompt asks the model to mark a sentence with an emotion: `[face:happy]`, `[face:angry]`, `[face:sad]`, `[face:relaxed]` or `[face:surprised]`. The face holds it while that sentence is heard, then eases back to neutral. A model that ignores the instruction leaves the face neutral, and so does an avatar without that expression.

The page takes the markers out of what it shows and says, and the plugin takes them out of the replies that Hermes stores. A marker can still show in the normal chat in these cases:

- **An interrupted reply** is stored as it was streamed, even with a marker that the interruption cut off, such as `[face:ha`. No Hermes hook sees it.
- **A reply that is still arriving**, in a companion's session that is open in the normal chat. The stored reply replaces it.
- **Text before a tool call** is stored with its markers when signed reasoning follows it, since the model's API refuses a changed conversation, and in a runtime that calls the model itself, such as the Codex app server.
- **A draft** that Hermes has the model go on from, such as a reply cut off at its length limit.
- **A reply that is only a marker** is stored with it, since Hermes ignores a rewrite that leaves no text.

The Companions page takes the markers out of those replies too, also when it opens the conversation again. It leaves one alone only when it is glued to a word, such as `edges[face:surprised]`: code is written like that, so it stays as text here and in the normal chat.

The model is still sent its earlier replies with their markers, since it stops writing any once it sees none of its own. To do so, the plugin keeps what the model wrote with markers in its own database, `plugin-data/companions/data.db` under the default Hermes root. It is deleted with its session, and kept while the session is only archived. A reply that the plugin can't match for certain, such as one that was edited or compressed, is sent as Hermes stores it.

### Gestures

The avatar can nod, shake its head, or make any other gesture while it speaks. The companion's section of the system prompt lists the gestures that the companion has, and asks the model to mark a sentence with one now and then: `[gesture:nod]`. The avatar plays it once, as that sentence starts to be heard. A name that the companion does not have is ignored.

- **Default gestures:** every companion has `nod` and `shake-head`. Upload a gesture of the same name to replace one.
- **Your own:** under **Clips** in the settings, upload a `.vrma` file, or a Mixamo `.fbx`, as a gesture and name it. The model picks a gesture by its name alone, so name it after what it shows, in up to 32 characters: a longer name is not offered.
- **From the next conversation:** Hermes writes a session's system prompt once, so the model learns of a new gesture when you start a new conversation. A deleted one is not played from then on.

Gesture markers are taken out, and sent back to the model, like those of emotions, and can still show in the normal chat in the same cases.

### Delete a profile

Hermes tells no plugin that it deleted a profile, so the plugin keeps what it stored for that profile: its avatar, backdrop, clips, voices and spoken-style setting, and the replies with markers of its sessions. A new profile of the same name starts with those settings.

To leave nothing behind, do this before you delete the profile, here `coder`:

1. In the settings of its companion, reset the avatar and the backdrop, delete the clips, empty the **Voice** field, and turn off **Ask for spoken-style replies**.
2. Delete each of its sessions with `hermes -p coder sessions delete <id>`, while `companions` is enabled for that profile. The plugin then deletes the replies that it kept of the session.

If the profile is already gone, create one of the same name and do step 1 there. The kept replies of its sessions can then go only with everything else that the plugin stores: stop Hermes, and delete `plugin-data/companions/` under the default Hermes root. That removes the settings and uploads of every profile.

### Licences of the bundled files

The default avatar and clips are CC0 1.0, not under this repository's MIT licence. Each has a notice beside it in `plugins/companions/dashboard/defaults/`, which names the exact commit it was taken from.

| File                     | What it is                               | Author     | Source                                                                                     |
| ------------------------ | ---------------------------------------- | ---------- | ------------------------------------------------------------------------------------------ |
| `avatar.vrm`             | Sakurada Fumiriya, a VRoid Studio sample | pixiv Inc. | [madjin/vrm-samples](https://github.com/madjin/vrm-samples)                                |
| `clips/idle.vrma`        | `Idle_Loop`                              | Quaternius | [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) |
| `clips/talking.vrma`     | `Idle_Talking_Loop`                      | Quaternius | [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) |
| `clips/folded-arms.vrma` | `Idle_FoldArms_Loop`                     | Quaternius | [Universal Animation Library 2](https://quaternius.itch.io/universal-animation-library-2)  |
| `clips/yes.vrma`         | `Yes`                                    | Quaternius | [Universal Animation Library 2](https://quaternius.itch.io/universal-animation-library-2)  |
| `clips/no.vrma`          | `Idle_No_Loop`                           | Quaternius | [Universal Animation Library 2](https://quaternius.itch.io/universal-animation-library-2)  |

The clips were converted to VRM Animation by [Sanami/open-vrma](https://huggingface.co/datasets/Sanami/open-vrma), also under CC0. The code that reads Mixamo files, `src/stage/mixamo/`, comes from pixiv under the MIT licence in its `LICENSE` file.

The Webapp bundle, `desktop/plugin.js`, holds three.js, three-vrm, three-vrm-animation, fflate and that Mixamo code, all under the MIT licence. Their notices are in `desktop/THIRD-PARTY-LICENSES.txt`, so every installed copy has them beside the bundle. `bun run build` writes the file from the `LICENSE` files of what the bundle includes, and `bun run build:check` fails when it is stale.

### Read a session's system prompt

To see whether a session has the section, export the session and print its prompt. For the current conversation of the `coder` profile's companion, take the newest ID that `hermes -p coder sessions list` prints:

```sh
hermes -p coder sessions export --session-id <id> - | jq --raw-output .system_prompt
```

The companions' part starts at the line `## Plugin Context: companions`. A session stores its prompt with its first message. On the dev stack, run the first command in the `hermes` container:

```sh
docker compose -f dev-stack/compose.yaml exec --user 10000 hermes \
  hermes -p coder sessions export --session-id <id> - | jq --raw-output .system_prompt
```

### Check it on a dev stack

Each script checks one part of the plugin in a headless browser, on a running [dev stack](dev-stack/README.md). It prints a line for each claim, and exits non-zero when one fails:

```sh
dev-stack/scripts/up.sh
plugins/companions/scripts/stage-check.sh
```

| Script                  | What it checks                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------- |
| `stage-check.sh`        | Each profile's avatar draws, idles and blinks, its hair moves, and the camera stops at its limits   |
| `chat-check.sh`         | A message is stored in a session of the picked profile, which the normal chat can continue          |
| `turn-check.sh`         | The page follows a turn: its states, tool calls, interruptions, failures and a turn already running |
| `approval-check.sh`     | A tool call that needs permission waits for your answer, and obeys it                               |
| `clarify-check.sh`      | A question of the agent's, alone or in a set, waits for your answer, and gets it                    |
| `connect-check.sh`      | An app the agent asks to connect waits for you, takes its key or sign-in, and can be skipped        |
| `connection-check.sh`   | The page says when the connection to Hermes is lost, and catches up once it is back                 |
| `speech-check.sh`       | The reply is said in order, the mouth moves only while it is heard, and a message cuts it off       |
| `first-audio.sh`        | The first sound comes before the reply is complete. It prints both times                            |
| `mic-check.sh`          | A spoken question is transcribed, sent and answered, and silence sends nothing                      |
| `voice-check.sh`        | Each profile speaks in its picked voice, told apart by the median pitch of what the page plays      |
| `spoken-style-check.sh` | The spoken-style part is in the system prompts of companion sessions only                           |
| `marker-check.sh`       | The face shows each emotion, the head makes the gestures, and no marker is shown or stored          |
| `upload-check.sh`       | An uploaded avatar and backdrop show for their profile only, outlast a restart and can be reset     |
| `clip-check.sh`         | An uploaded clip plays as a gesture or in its state, outlasts a restart and can be deleted          |

`check-all.sh` runs every check in the table but `first-audio.sh`, one after another, and prints one line for each. `check-all.sh --doctor` only says whether the stack is worth checking: the Webapp answers, and it serves this checkout's build.

- **What they need:** `agent-browser`, and for most of them `bun`, `docker` and `jq`. The comment at the top of each script lists its own needs. The checks that speak need the internet, for Edge's voices.
- **What they change:** `upload-check.sh` and `clip-check.sh` replace, then delete, the files of the `default` and `coder` profiles, and restart the stack. `voice-check.sh` leaves both profiles with the configured voice. `marker-check.sh` replaces, then deletes, a gesture named `wave` of the `default` profile.
- **Which stack:** they find it through `HERMES_PORT` and `COMPOSE_PROJECT_NAME`, as in [dev-stack/README.md](dev-stack/README.md#run-two-stacks-side-by-side).

To see every emotion and the default gestures yourself, play the demo in a browser window. It takes just over a minute. Without the variable, it runs unseen:

```sh
AGENT_BROWSER_HEADED=1 plugins/companions/scripts/marker-check.sh
```

`slow-model.sh` gives the stack a model that streams slowly enough to watch, and `slow-model.sh --stop` gives the mock one back. Several checks run it themselves.

### Measure how well models write markers

`marker-rates.ts` measures how often each model writes the markers, whether it writes them correctly, and whether the emotion fits the sentence. It prints a table, and needs a running dev stack:

```sh
OPENROUTER_API_KEY=... bun plugins/companions/scripts/marker-rates.ts
```

**It spends real money on OpenRouter:** about 95 model calls for each model. Nothing in the gate runs it. `marker-rates-prompts.json` holds the messages that it sends, and `marker-rates-stack.ts` connects it to the stack and to OpenRouter.

### Other scripts

The other files in `plugins/companions/scripts/` are parts of the checks: `webapp.sh` and `speech-settings.sh` drive the page, `slow-model.py` is the slow model, `made-up-fbx.ts` makes the files that `clip-check.sh` uploads, and each `<name>-check.ts` runs in the page for its `.sh`.

### Change the default avatar

These scripts need no dev stack:

- `fetch-candidates.sh` downloads VRoid's CC0 sample models into `assets/candidates/`, which Git ignores.
- `arm-check.ts` measures how deep each model's arms sink into its body in the default clips, and fails past 1 cm. Run it with `bun plugins/companions/scripts/arm-check.ts assets/candidates`.
- `shrink-textures.py IN.vrm OUT.vrm` shrinks a model's textures with ImageMagick. Write the result to `plugins/companions/dashboard/defaults/avatar.vrm`, and update the notice beside it.

## Development

The repository is a Bun workspace. Each plugin lives in `plugins/<name>/`, and `packages/ui/` (`@hermes-plugins/ui`) holds what the plugins share: the declaration of the Webapp's plugin SDK (`@hermes-plugins/ui/sdk`) and its stand-in for tests (`@hermes-plugins/ui/testing`). The library ships as TypeScript source, and each plugin's bundle inlines what it uses.

Install the dependencies, which also installs the pre-commit hook:

```sh
nix develop
bun install
```

Run the gate (format, lint, typecheck, tests with coverage, the bundles' freshness, the install scan, the fallow audit and the Python checks) in the dev shell:

```sh
bun run check
```

The install scan is `scripts/install-scan.py`. `hermes plugins install` scans a plugin's files first, and asks or refuses when it rates a finding high. The script fails on the bytes, file types and links that it rates so, such as an invisible character in a bundle. It does not know the scan's list of suspicious phrases and commands. To run the real install with every rule, in Hermes' own image, give the probe a checkout or a pushed commit:

```sh
.agents/probes/hermes-install.sh . plugins/companions
.agents/probes/hermes-install.sh benfeather/hermes-plugins plugins/companions --ref <commit>
```

`nix flake check` runs the Nix lint and the Python checks without the dev shell.

To try a plugin in a real Webapp, start the dev stack: Hermes with every plugin here enabled, and a Honcho filled with made-up memory. See [dev-stack/README.md](dev-stack/README.md).

```sh
dev-stack/scripts/up.sh
```

## License

[MIT](LICENSE)
