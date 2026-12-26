"""The section the companions add to the system prompts of the sessions that their page creates."""

from collections.abc import Callable, Mapping, Sequence
from typing import cast

from .speech_settings import wants_spoken_style
from .storage import database

type Part = Callable[[str], str | None]
"""Gives a profile's companion one paragraph of its section, or None when it has none to add."""

SPOKEN_STYLE = (
    "Your replies in this conversation are read aloud by a text-to-speech voice. Write them in "
    "natural spoken English, in the short, plain sentences you would say to someone in the room. Use "
    "no Markdown, headings, lists, tables, emoji or code. When an answer needs code, a command or a "
    "long path, say in words what it does instead."
)


def _spoken_style(profile: str) -> str | None:
    return SPOKEN_STYLE if wants_spoken_style(profile) else None


PARTS: Sequence[Part] = (_spoken_style,)


def section_text(profile: str, parts: Sequence[Part] = PARTS) -> str:
    """What the parts say to that profile's companion now. It is empty when none has anything."""
    return "\n\n".join(text for part in parts if (text := part(profile)))


def _stored_section(conversation_id: str) -> str | None:
    with database() as db:
        found = db.execute(
            "SELECT section FROM conversation_section WHERE conversation_id = ?",
            (conversation_id,),
        )
        row = cast("tuple[str] | None", found.fetchone())
    return row[0] if row else None


def _companion_of(session_id: str) -> str | None:
    """The profile whose companion talks in that session now."""
    with database() as db:
        found = db.execute(
            "SELECT profile FROM current_session WHERE session_id = ?", (session_id,)
        )
        row = cast("tuple[str] | None", found.fetchone())
    return row[0] if row else None


def companion_section(session: Mapping[str, str]) -> str:
    """The section of a session, by what Hermes says of it. It is empty for any that the page did not
    create.

    Hermes asks again after it compresses a conversation, which may also change its `session_id`. The
    conversation then keeps the section it started with, whatever the user has switched since.
    """
    # It has its parent's `conversation_id`, and answers its parent rather than the user
    if session["platform"] == "subagent":
        return ""
    stored = _stored_section(session["conversation_id"])
    if stored is not None:
        return stored
    profile = _companion_of(session["session_id"])
    if profile is None:
        return ""
    text = section_text(profile)
    with database() as db:
        _ = db.execute(
            "INSERT OR IGNORE INTO conversation_section VALUES (?, ?)",
            (session["conversation_id"], text),
        )
    return text
