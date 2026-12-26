"""Takes the markers out of a reply as Hermes stores it. The page's `src/speech/markers.ts` reads the
same markers from the stream, and says why they are written as they are."""

import re
from typing import cast

KINDS = ("face", "gesture")
"""What a marker can be about. Another kind goes here, and in the page's reader."""

EMOTIONS = ("happy", "angry", "sad", "relaxed", "surprised")

LONGEST_NAME = 32
"""A longer name makes no marker, here or in the page's reader."""

_MARKER = re.compile(
    rf"(?<![\w`])\[(?:{'|'.join(KINDS)}): ?[\w-]{{1,{LONGEST_NAME}}}\](?![(`])(?P<space>\s*)",
    re.IGNORECASE,
)


def _space_left(before: str, space: str) -> str:
    """What is left of the space after a marker, so that no gap or empty line is left in its place."""
    if before == "":
        return ""
    if before.endswith("\n"):
        return re.sub(r"^[ \t]*\n?", "", space)
    return space.lstrip(" \t") if before[-1].isspace() else space


def without_markers(reply: str) -> str:
    """The reply without its markers, whether or not their names are known."""
    text = ""
    at = 0
    for marker in _MARKER.finditer(reply):
        text += reply[at : marker.start()]
        text += _space_left(text, cast("str", marker["space"]))
        at = marker.end()
    return text + reply[at:]
