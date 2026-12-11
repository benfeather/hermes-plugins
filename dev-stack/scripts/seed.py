#!/usr/bin/env python3
"""seed.py: regenerates dev-stack/seed/honcho.sql.gz, the Honcho database a fresh dev stack restores.

It starts a throwaway copy of the stack's Honcho on an empty database (its own Compose project, so a
running dev stack is untouched) and writes the made-up memory in seed/content.json into it: the
workspace, peers, sessions, messages, peer cards and conclusions through Honcho's API, then the rest
through seed/complete.sql. It dumps the database and removes the copy. Nothing calls a real model:
the stack's mock provider answers Honcho's embedding calls.

    dev-stack/scripts/seed.py
"""

import gzip
import json
import os
import secrets
import subprocess
import tempfile
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path
from typing import IO, Literal, NotRequired, TypedDict, cast, final

STACK = Path(__file__).resolve().parent.parent
SEED = STACK / "seed"
PROJECT = "hermes-plugins-seed"

MessageRef = tuple[str, int]
Row = dict[str, object]


class Session(TypedDict):
    key: str
    id: str
    ai_peer: str
    started: str
    scopes: list[str]
    summaries: dict[str, str]
    messages: list[tuple[Literal["user", "ai"], str]]


class Conclusion(TypedDict):
    key: str
    observer: str
    level: str
    content: str
    session: NotRequired[str]
    messages: NotRequired[list[MessageRef]]
    premises: NotRequired[list[str]]
    times_derived: NotRequired[int]


class Removed(TypedDict):
    content: str
    level: str
    session: NotRequired[str]
    replaced_by: NotRequired[str]


class Dream(TypedDict):
    observer: str
    status: str
    trigger_reason: str
    started_at: str
    minutes: int
    created: list[tuple[str, str]]
    removed: NotRequired[list[Removed]]
    card_before: NotRequired[list[str] | None]
    card_after: NotRequired[list[str]]


class PeerCard(TypedDict):
    observer: str
    observed: str
    card: list[str]


class Content(TypedDict):
    workspace: str
    user_peer: str
    sessions: list[Session]
    peer_cards: list[PeerCard]
    conclusions: list[Conclusion]
    dreams: list[Dream]


def compose(*args: str, env: dict[str, str], stdin: bytes | None = None) -> bytes:
    """Runs `docker compose` on the throwaway seeding project."""
    command = [
        "docker",
        "compose",
        "-p",
        PROJECT,
        "-f",
        str(STACK / "compose.yaml"),
        *args,
    ]
    run = subprocess.run(
        command, input=stdin, env=env, check=True, stdout=subprocess.PIPE
    )
    return run.stdout


def call(url: str, body: object, method: str = "POST") -> object:
    data = json.dumps(body).encode()
    headers = {"Content-Type": "application/json"}
    request = urllib.request.Request(url, data, headers, method=method)
    with cast(IO[bytes], urllib.request.urlopen(request, timeout=30)) as response:
        return cast(object, json.load(response))


def ids_of(response: object) -> list[str]:
    """The ids of the rows a batch create returned, in order."""
    if not isinstance(response, list):
        raise TypeError(f"expected a list of created rows, got {response!r}")
    return [str(cast(Row, row)["id"]) for row in cast(list[object], response)]


def nanoid() -> str:
    """An id in the shape Honcho gives its rows: 21 URL-safe characters."""
    return secrets.token_urlsafe(16)[:21]


@final
class Seed:
    """The content, the ids Honcho gives its rows, and the rows complete.sql writes from them."""

    def __init__(self, content: Content) -> None:
        self.content: Content = content
        self.ws: str = content["workspace"]
        self.user: str = content["user_peer"]
        self.sessions: dict[str, Session] = {s["key"]: s for s in content["sessions"]}
        self.conclusions: dict[str, Conclusion] = {
            c["key"]: c for c in content["conclusions"]
        }
        self.message_ids: dict[MessageRef, str] = {}
        self.conclusion_ids: dict[str, str] = {}

    def message_time(self, ref: MessageRef) -> datetime:
        """When a seed message was sent: two minutes after the one before it."""
        started = datetime.fromisoformat(self.sessions[ref[0]]["started"])
        return started + timedelta(minutes=2 * ref[1])

    def conclusion_time(self, key: str) -> datetime:
        """When a conclusion was made: by its dream, else just after the newest thing it rests on."""
        for dream in self.content["dreams"]:
            made = [created for created, _ in dream["created"]]
            if key in made:
                started = datetime.fromisoformat(dream["started_at"])
                return started + timedelta(seconds=40 * (made.index(key) + 1))
        conclusion = self.conclusions[key]
        bases = [self.message_time((s, i)) for s, i in conclusion.get("messages", [])]
        bases += [self.conclusion_time(p) for p in conclusion.get("premises", [])]
        return max(bases) + timedelta(minutes=5)

    def write_sessions(self, api: str) -> None:
        """Creates the workspace, its peers and the sessions with their messages."""
        _ = call(api, {"id": self.ws})
        for peer in sorted(
            {self.user, *(s["ai_peer"] for s in self.sessions.values())}
        ):
            _ = call(f"{api}/{self.ws}/peers", {"id": peer})
        for key, session in self.sessions.items():
            peers: dict[str, Row] = {self.user: {}, session["ai_peer"]: {}}
            body = {"id": session["id"], "peers": peers, "scopes": session["scopes"]}
            _ = call(f"{api}/{self.ws}/sessions", body)
            batch = [
                {
                    "peer_id": self.user if speaker == "user" else session["ai_peer"],
                    "content": text,
                    "created_at": self.message_time((key, index)).isoformat(),
                }
                for index, (speaker, text) in enumerate(session["messages"])
            ]
            url = f"{api}/{self.ws}/sessions/{session['id']}/messages"
            for index, message_id in enumerate(ids_of(call(url, {"messages": batch}))):
                self.message_ids[key, index] = message_id

    def write_memory(self, api: str) -> None:
        """Creates the peer cards and the conclusions."""
        for card in self.content["peer_cards"]:
            observer, observed = card["observer"], card["observed"]
            target = "" if observer == observed else f"?target={observed}"
            url = f"{api}/{self.ws}/peers/{observer}/card{target}"
            _ = call(url, {"peer_card": card["card"]}, method="PUT")
        batch = [
            {
                "content": c["content"],
                "observer_id": c["observer"],
                "observed_id": self.user,
                "session_id": self.sessions[c["session"]]["id"]
                if "session" in c
                else None,
            }
            for c in self.conclusions.values()
        ]
        created = ids_of(call(f"{api}/{self.ws}/conclusions", {"conclusions": batch}))
        self.conclusion_ids = dict(zip(self.conclusions, created, strict=True))

    def session_rows(self) -> list[Row]:
        """Each session's start and summaries; complete.sql ties them to its last message."""
        return [
            {"name": s["id"], "created_at": s["started"], "summaries": s["summaries"]}
            for s in self.sessions.values()
        ]

    def conclusion_rows(self) -> Row:
        """Each conclusion's level and time, and its links to premises and cited messages."""
        ids = self.conclusion_ids
        return {
            "conclusions": [
                {
                    "id": ids[key],
                    "level": c["level"],
                    "times_derived": c.get("times_derived", 1),
                    "created_at": self.conclusion_time(key).isoformat(),
                }
                for key, c in self.conclusions.items()
            ],
            "premises": [
                {
                    "derived_id": ids[key],
                    "source_id": ids[premise],
                    "position": position,
                }
                for key, c in self.conclusions.items()
                for position, premise in enumerate(c.get("premises", []))
            ],
            "cited": [
                {
                    "conclusion_id": ids[key],
                    "message_id": self.message_ids[s, i],
                    "position": n,
                }
                for key, c in self.conclusions.items()
                for n, (s, i) in enumerate(c.get("messages", []))
            ],
        }

    def dream_rows(self, dream: Dream) -> tuple[Row, list[Row]]:
        """A dream run and the changes it made; complete.sql counts them into the run."""
        run = nanoid()
        finished = datetime.fromisoformat(dream["started_at"]) + timedelta(
            minutes=dream["minutes"]
        )
        ids = self.conclusion_ids
        base: Row = {"run_id": run, "created_at": finished.isoformat()}
        changes: list[Row] = [
            {
                **base,
                "kind": "created",
                "created_at": self.conclusion_time(key).isoformat(),
                "specialist": specialist,
                "conclusion_id": ids[key],
                "level": self.conclusions[key]["level"],
                "source_ids": [
                    ids[p] for p in self.conclusions[key].get("premises", [])
                ],
            }
            for key, specialist in dream["created"]
        ]
        for removed in dream.get("removed", []):
            session, replaced = removed.get("session"), removed.get("replaced_by")
            changes.append(
                {
                    **base,
                    "kind": "removed",
                    "specialist": "deduction",
                    "conclusion_id": nanoid(),
                    "level": removed["level"],
                    "content": removed["content"],
                    "session_name": self.sessions[session]["id"] if session else None,
                    "replaced_by": ids[replaced] if replaced else None,
                }
            )
        if "card_after" in dream:
            card = {
                "peer_card_before": dream.get("card_before"),
                "peer_card_after": dream["card_after"],
            }
            changes.append(
                {**base, "kind": "peer_card", "specialist": "induction", **card}
            )
        keys = ("observer", "status", "trigger_reason", "started_at", "minutes")
        return {"id": run, **{k: dream[k] for k in keys}}, changes

    def sql_doc(self) -> str:
        """The rows complete.sql writes, as the JSON it reads from :'doc'."""
        dreams = [self.dream_rows(dream) for dream in self.content["dreams"]]
        doc: Row = {
            "first": min(s["started"] for s in self.sessions.values()),
            "sessions": self.session_rows(),
            **self.conclusion_rows(),
            "runs": [run for run, _ in dreams],
            "changes": [change for _, changes in dreams for change in changes],
        }
        return json.dumps(doc)


def main() -> None:
    content = cast(
        Content, json.loads((SEED / "content.json").read_text(encoding="utf-8"))
    )
    seed = Seed(content)
    with tempfile.TemporaryDirectory() as scratch:
        # The stack restores this dump into its empty database: an empty one leaves Honcho bare.
        empty = Path(scratch) / "empty.sql.gz"
        _ = empty.write_bytes(gzip.compress(b""))
        empty.chmod(0o644)
        env = {**os.environ, "HONCHO_SEED_DUMP": str(empty), "HONCHO_PORT": "0"}
        try:
            _ = compose("up", "--detach", "--wait", "--quiet-pull", "honcho", env=env)
            address = compose("port", "honcho", "8000", env=env).decode().strip()
            api = f"http://{address}/v3/workspaces"
            seed.write_sessions(api)
            seed.write_memory(api)
            psql = [
                "psql",
                "-q",
                "-v",
                "ON_ERROR_STOP=1",
                "-U",
                "postgres",
                "-v",
                f"workspace={seed.ws}",
                "-v",
                f"user={seed.user}",
            ]
            script = (SEED / "complete.sql").read_bytes()
            psql += ["-v", f"doc={seed.sql_doc()}"]
            _ = compose("exec", "-T", "honcho-db", *psql, env=env, stdin=script)
            dump = ["pg_dump", "-U", "postgres", "--no-owner", "--no-privileges"]
            data = compose("exec", "-T", "honcho-db", *dump, env=env)
        finally:
            _ = compose("down", "--volumes", "--remove-orphans", env=env)
    _ = (SEED / "honcho.sql.gz").write_bytes(gzip.compress(data, mtime=0))
    print("seed: wrote dev-stack/seed/honcho.sql.gz")


if __name__ == "__main__":
    main()
