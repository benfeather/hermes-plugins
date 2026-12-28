# Verifying the plugins

How an agent drives the plugins the way a user does, in the Webapp of a throwaway Hermes, and keeps the proof. The surface is the Hermes Webapp's pages. `bun run check` is the gate for everything that needs no running Hermes.

## Launch

```sh
dev-stack/scripts/up.sh --reset
```

It starts Hermes 1.1.1 and Honcho in Docker from empty volumes, seeds them, links every plugin of this checkout into both profiles (`default` and `coder`) and enables it. It returns once the Webapp answers, and prints its address. The sign-in is `dev` / `dev`. Every model call goes to a mock model, so nothing spends.

Two stacks run side by side when each has its own `COMPOSE_PROJECT_NAME`, `HERMES_PORT` and `HONCHO_PORT`, exported in the shell that runs every command here: see [dev-stack/README.md](../../dev-stack/README.md#run-two-stacks-side-by-side). Drive only a stack you started.

A change to a page shows after a reload. A new plugin, or a change to a backend, needs `dev-stack/scripts/up.sh --restart`.

## Doctor

```sh
plugins/companions/scripts/check-all.sh --doctor
```

It reads only: the Webapp answers on `HERMES_PORT`, and each committed `desktop/plugin.js`, which the stack serves, is built from this checkout's source. Run it before the first drive and after anything surprising.

## Drive

The checks drive the Webapp in a headless browser with `agent-browser`, through the helpers of `plugins/companions/scripts/webapp.sh`: `open_webapp` signs in and turns the page on, `open_companions` and `pick_profile <name>` reach a companion, `button '<its name>'` presses by ARIA name, `send_message '<text>'` types and sends, and `holds '<JavaScript>' <seconds>` waits for the page to reach a state. Each `<name>-check.ts` beside a check is loaded into the page to read what a user cannot be asked for: a bone's turn, the mouth's opening, the pitch of what is played.

Set `AGENT_BROWSER_HEADED=1` to watch a check in a browser window.

## Evidence

A check prints `ok: <claim>` or `FAILED: <claim>` for each thing it saw, with the measured value where there is one, and exits non-zero when any failed. Beside what the page shows, the checks read what Hermes stored: the session, its messages and its system prompt, and the files on disk.

```sh
plugins/companions/scripts/check-all.sh
```

runs them all in order and keeps each one's output in a new folder under `$TMPDIR`, whose path it prints. That folder survives the cleanup below.

The speech checks reach Microsoft's Edge TTS over the internet. When it is down, a check fails on a claim about a voice or a sound, and the Hermes container's log names the refused request: run that check again before reading its failure as the plugin's.

## Cleanup

```sh
docker compose -f dev-stack/compose.yaml down --volumes
```

under the same three variables as the launch. It stops that stack alone and deletes its volumes. The checks close their own browser sessions, and delete the files and settings they made.

## Features

Each check is the recipe of one feature of `companions`, and its header says what it needs and what it changes.

- [stage-check.sh](../../plugins/companions/scripts/stage-check.sh): each profile's avatar draws, idles, blinks and looks at the camera.
- [chat-check.sh](../../plugins/companions/scripts/chat-check.sh): a message becomes a normal session of the picked profile.
- [turn-check.sh](../../plugins/companions/scripts/turn-check.sh): the page's states through a turn, its tool calls, an interruption, a failure.
- [approval-check.sh](../../plugins/companions/scripts/approval-check.sh): a tool call that needs permission waits for the answer and obeys it.
- [clarify-check.sh](../../plugins/companions/scripts/clarify-check.sh): a question of the agent's, alone or in a set, waits for the answer and gets it.
- [connect-check.sh](../../plugins/companions/scripts/connect-check.sh): an app the agent asks to connect is allowed, signed in to, tried again or skipped on the page.
- [connection-check.sh](../../plugins/companions/scripts/connection-check.sh): the page says when the connection to Hermes is lost, and catches up once it is back.
- [speech-check.sh](../../plugins/companions/scripts/speech-check.sh): the reply is spoken in order and the mouth follows the sound.
- [mic-check.sh](../../plugins/companions/scripts/mic-check.sh): a spoken question is transcribed, sent and answered.
- [voice-check.sh](../../plugins/companions/scripts/voice-check.sh): each profile speaks in its picked voice.
- [spoken-style-check.sh](../../plugins/companions/scripts/spoken-style-check.sh): the spoken-style part is in companion sessions' prompts only.
- [marker-check.sh](../../plugins/companions/scripts/marker-check.sh): emotions and gestures follow the reply's markers, which are never shown or stored, and are sent back to the model.
- [clip-check.sh](../../plugins/companions/scripts/clip-check.sh): an uploaded `.vrma` or Mixamo `.fbx` plays in its state or as a gesture.
- [upload-check.sh](../../plugins/companions/scripts/upload-check.sh): an uploaded avatar and backdrop show for their profile and outlast a restart.

Outside the stack: `.agents/probes/hermes-install.sh . plugins/<name> --no-enable` runs the real `hermes plugins install` in the Hermes image and prints the scan's verdict, and `bun plugins/companions/scripts/arm-check.ts <folder>` measures how deep the arms of the bundled avatar, and of every VRM in a folder, reach into their bodies.

`honcho-browser` has its own check, `plugins/honcho-browser/scripts/speed-check.py`, described in the README.
