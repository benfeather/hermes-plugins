#!/usr/bin/env python3
"""slow-model.py: an OpenAI-compatible model for the dev stack that streams slowly enough to watch. It
calls the `terminal` tool for a message with "use a tool", and with a command that Hermes asks the
user's approval for in one with "ask me first". It answers one with "use markdown" in Markdown, one
with "show emotions" with a marker for each emotion and one with "make gestures" with a marker for each
default gesture. Its answer to one with "at length" takes half a minute, and it fails for one with
"fail now". `GET /asked` lists the
messages of each request it streamed an answer to, the oldest first."""

import json
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import cast, override

WORD_SECONDS = 0.08
COMMAND = "sleep 3; echo done"
# Hermes asks about any script given to a shell. This one prints `ran-42`, which its own text lacks
ASKED_COMMAND = "bash -c 'echo ran-$((40 + 2))'"
REPLY = "This is a slow reply, streamed word by word. " * 6
LONG_REPLY = REPLY * 7
MARKDOWN = """Here is **the first part** of the reply.

```sh
echo "Never say this. Nor this."
```

| Fruit | Price |
| ----- | ----- |
| Never | read  |

- The second part is an *item* of a list.

And this one is the last."""

EMOTIONS = (
    "[face:happy] Oh good, the build is green again! Every test has passed since this morning. "
    "[face:sad] Sadly, the old server did not make it. [face:angry] Someone unplugged it without "
    "asking! [face:surprised] Wait, it is running after all? [face:smug] I knew it all along, of "
    "course. [face:relaxed] Then we can all take the rest of the day off."
)
GESTURES = (
    "Let me tell you how the whole day has gone so far. [gesture:nod] Yes, the build has been green "
    "since very early this morning. [face:sad] [gesture:shake-head] No, the old server did not come "
    "back after the storm. [gesture:backflip] We can all do without it for another day or two."
)
PIECE = 5


asked_with: list[list[dict[str, object]]] = []


def chunk(delta: dict[str, object], finish: str | None = None) -> bytes:
    choice = {"index": 0, "delta": delta, "finish_reason": finish}
    body = {"id": "slow", "object": "chat.completion.chunk", "choices": [choice]}
    return f"data: {json.dumps(body | {'created': 0, 'model': 'slow'})}\n\n".encode()


class Handler(BaseHTTPRequestHandler):
    @override
    def log_message(self, format: str, *args: object) -> None:
        pass

    def send_json(self, status: int, body: dict[str, object]) -> None:
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        _ = self.wfile.write(data)

    def do_GET(self) -> None:
        if self.path == "/asked":
            self.send_json(200, {"asked": asked_with})
        else:
            self.send_json(200, {"object": "list", "data": [{"id": "mock-model"}]})

    def do_POST(self) -> None:
        length = int(self.headers["Content-Length"])
        body = cast("dict[str, object]", json.loads(self.rfile.read(length)))
        messages = cast("list[dict[str, object]]", body["messages"])
        last = messages[-1]
        asked = json.dumps(last.get("content")) if last.get("role") == "user" else ""
        if "fail now" in asked:
            self.send_json(400, {"error": {"message": "The slow model failed."}})
        elif not body.get("stream"):
            message = {"role": "assistant", "content": "A slow title"}
            choice = {"index": 0, "message": message, "finish_reason": "stop"}
            self.send_json(200, {"object": "chat.completion", "choices": [choice]})
        else:
            asked_with.append(messages)
            asks = ASKED_COMMAND if "ask me first" in asked else None
            command = COMMAND if "use a tool" in asked else asks
            marked = EMOTIONS if "show emotions" in asked else None
            marked = GESTURES if "make gestures" in asked else marked
            if marked:
                pieces = [
                    marked[at : at + PIECE] for at in range(0, len(marked), PIECE)
                ]
            else:
                reply = MARKDOWN if "use markdown" in asked else REPLY
                reply = LONG_REPLY if "at length" in asked else reply
                words = ("Let me look. " if command else reply).split(" ")
                pieces = [f"{word} " for word in words]
            self.stream(pieces, command=command)

    def stream(self, pieces: list[str], *, command: str | None) -> None:
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        try:
            for piece in pieces:
                _ = self.wfile.write(chunk({"content": piece}))
                time.sleep(WORD_SECONDS)
            if command:
                function = {
                    "name": "terminal",
                    "arguments": json.dumps({"command": command}),
                }
                call = {"index": 0, "id": f"call_{time.time_ns()}", "type": "function"}
                calls = [call | {"function": function}]
                _ = self.wfile.write(chunk({"tool_calls": calls}))
            _ = self.wfile.write(chunk({}, "tool_calls" if command else "stop"))
            _ = self.wfile.write(b"data: [DONE]\n\n")
        except (BrokenPipeError, ConnectionResetError):
            # Hermes hangs up on an interrupted reply
            return


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8000), Handler).serve_forever()
