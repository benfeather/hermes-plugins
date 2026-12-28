"""What the model wrote in each companion's session, kept to send it back with its markers. Hermes'
message IDs are not known when a reply is kept, so it is found by the text that Hermes stores of it."""

from collections.abc import Mapping, Sequence
from hashlib import sha256
from typing import NamedTuple, cast

from .storage import database, database_to_read


class Reply(NamedTuple):
    """One text of the model's, as Hermes stores it and as the model wrote it."""

    stored: str
    written: str


type KeptReplies = Mapping[str, Sequence[str | None]]
"""By the key of a stored text, what the model wrote each time, the oldest first. None is a text that
had no markers."""


def key_of(stored: str) -> str:
    """The key of a stored text. Hermes trims some texts and not others, so the space around is left out."""
    return sha256(stored.strip().encode()).hexdigest()


def keep_replies(session_id: str, replies: Sequence[Reply]) -> None:
    """Keep the session's next replies. Those without markers count too: one may have the words of
    another that has some."""
    rows = [
        (session_id, key_of(stored), None if written == stored else written)
        for stored, written in replies
        if stored.strip()
    ]
    if not rows:
        return
    with database() as db:
        _ = db.executemany(
            "INSERT INTO kept_reply (session_id, stored, written) VALUES (?, ?, ?)",
            rows,
        )


def forget_replies(session_ids: Sequence[str]) -> None:
    """Delete all that was kept of some sessions."""
    with database() as db:
        _ = db.executemany(
            "DELETE FROM kept_reply WHERE session_id = ?",
            [(session_id,) for session_id in session_ids],
        )


def kept_replies(session_id: str) -> KeptReplies:
    """All that was kept of a session. It is empty for one that is not a companion's."""
    with database_to_read() as db:
        found = db.execute(
            "SELECT stored, written FROM kept_reply WHERE session_id = ? ORDER BY position",
            (session_id,),
        )
        rows = cast("list[tuple[str, str | None]]", found.fetchall())
    kept: dict[str, list[str | None]] = {}
    for stored, written in rows:
        kept.setdefault(stored, []).append(written)
    return kept
