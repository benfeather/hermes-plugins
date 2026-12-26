"""The section the companions add to the system prompts of the sessions that their page creates."""

from collections.abc import Callable, Iterable, Mapping, Sequence
from typing import cast

from .clips import clips_of
from .markers import EMOTIONS, LONGEST_NAME
from .sessions import record_companion_session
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

FACE = (
    "In this conversation you have an animated face. To show an emotion while a sentence is spoken, "
    f"put one of these markers at its start: {', '.join(f'[face:{name}]' for name in EMOTIONS)}. For "
    'example: "[face:happy] The build is green again!" A sentence without a marker has a neutral '
    "face. Mark the sentences that carry a feeling, not every one, and write a marker exactly as it "
    "is here. The user never sees or hears the markers, so do not mention them. They are also taken "
    "out of your earlier replies: keep using them, though you see none there."
)


DEFAULT_GESTURES = ("nod", "shake-head")
"""The bundled gestures, which every companion has. The page's `src/use-gestures.ts` gives their clips."""


def gesture_text(names: Iterable[str]) -> str | None:
    """The paragraph that offers the gestures of those names, or None when there are none to offer. It
    leaves out a name that is too long for a marker."""
    offered = sorted({name for name in names if len(name) <= LONGEST_NAME})
    if not offered:
        return None
    return (
        "In this conversation you also have a body that can make gestures. To make one while a "
        "sentence is spoken, put its marker at the start of that sentence. These are all the gestures "
        f"you have: {', '.join(f'[gesture:{name}]' for name in offered)}. For example: "
        f'"[gesture:{offered[0]}] That is what I think too." A sentence can have a gesture and an '
        "emotion, one marker after the other, but only one gesture. Stay calm: make a gesture now and "
        "then, where a person would, and not in every sentence. The user never sees or hears these "
        "markers either, so do not mention them. They too are taken out of your earlier replies: keep "
        "using them, though you see none there."
    )


def _face(_: str) -> str:
    return FACE


def _gestures(profile: str) -> str | None:
    own = [clip.gesture for clip in clips_of(profile) if clip.gesture]
    return gesture_text([*DEFAULT_GESTURES, *own])


def _spoken_style(profile: str) -> str | None:
    return SPOKEN_STYLE if wants_spoken_style(profile) else None


PARTS: Sequence[Part] = (_face, _gestures, _spoken_style)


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
        if stored:
            record_companion_session(session["session_id"])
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
    record_companion_session(session["session_id"])
    return text
