#!/usr/bin/env python3
"""Write the seed's titled sessions into each profile's Hermes database, as Hermes' own chats.

`hermes-setup.sh` runs it with the seed's content file as its argument. A session already there is
left as it is.
"""

import json
import os
import sys
from pathlib import Path
from typing import NotRequired, TypedDict, cast

from persistence.conversation.sessions import NewSession
from persistence_assembly import open_persistence, profile_scope

DEFAULT_AI_PEER = "hermes"


class Session(TypedDict):
    """A seeded session: its ID, the profile's AI peer, and its chat title, if it has one."""

    id: str
    ai_peer: str
    title: NotRequired[str]


class Content(TypedDict):
    """The part of the seed file this script reads."""

    sessions: list[Session]


def profile_home(root: Path, ai_peer: str) -> Path:
    """The home of the profile whose AI peer is `ai_peer`, under the Hermes home `root`."""
    return root if ai_peer == DEFAULT_AI_PEER else root / "profiles" / ai_peer


def main() -> None:
    """Write each titled session the seed holds that its profile's database lacks."""
    content = cast("Content", json.loads(Path(sys.argv[1]).read_text(encoding="utf-8")))
    root = Path(os.environ["HERMES_HOME"])
    written = 0
    for session in content["sessions"]:
        title = session.get("title")
        if not title:
            continue
        home = profile_home(root, session["ai_peer"])
        with open_persistence(profile_scope(home=home), eager=True) as store:
            if store.sessions.get(session["id"]) is not None:
                continue
            _ = store.sessions.create(
                NewSession(session_id=session["id"], source="cli")
            )
            _ = store.sessions.set_title(session["id"], title)
            written += 1
    print(f"hermes-chats: wrote {written} titled chats")


if __name__ == "__main__":
    main()
