"""Takes the markers out of a reply as Hermes stores it. The page's `src/speech/markers.ts` reads the
same markers from the stream, and says why they are written as they are."""

import json
import re
from collections.abc import Mapping
from pathlib import Path
from typing import TypedDict, cast


class _MarkerNames(TypedDict):
    """The names both readers know. The emotions are keys, which the page's types need."""

    emotions: Mapping[str, bool]
    nameLimit: int
    gestures: Mapping[str, str]


_names = cast(
    "_MarkerNames", json.loads(Path(__file__).with_name("markers.json").read_text())
)

KINDS = ("face", "gesture")
"""What a marker can be about. Another kind goes here, and in the page's reader."""

EMOTIONS = tuple(_names["emotions"])

DEFAULT_GESTURES = tuple(_names["gestures"])
"""The bundled gestures, which every companion has. The file names the clip of each."""

LONGEST_NAME = _names["nameLimit"]
"""A longer name makes no marker, here or in the page's reader."""

_MARKER = re.compile(
    rf"(?<![\w`])\[(?:{'|'.join(KINDS)}): ?[\w-]{{1,{LONGEST_NAME}}}\](?![(`])(?P<space>\s*)",
    re.IGNORECASE,
)


def _space_left(before: str, space: str) -> str:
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
