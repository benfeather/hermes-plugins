"""The clips a user gave each profile's companion. Each is played in one state, or is a named gesture."""

import re
import shutil
import sqlite3
from contextlib import suppress
from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO, Literal, cast
from uuid import uuid4

from .storage import database

State = Literal["idle", "listening", "thinking", "talking"]

GESTURE_NAME = re.compile(r"[a-z0-9-]+")


@dataclass(frozen=True)
class Clip:
    """A stored clip: its file's name, which no other file ever has, and its state or its gesture."""

    file: str
    state: State | None
    gesture: str | None


class TakenError(Exception):
    """Another clip of the companion has that state or that name. Its message is for the user."""


class MissingClipError(Exception):
    """The companion has no such clip."""


def is_gesture_name(name: str) -> bool:
    """Whether a gesture can have that name."""
    return GESTURE_NAME.fullmatch(name) is not None


def _folder(db: sqlite3.Connection) -> Path:
    main = cast("tuple[int, str, str]", db.execute("PRAGMA database_list").fetchone())
    return Path(main[2]).parent / "files"


def _forget(db: sqlite3.Connection, condition: str, *values: str) -> list[Path]:
    """Delete the rows of some clips. Their files must outlive the transaction, which may yet roll
    back."""
    rows = cast(
        "list[tuple[str]]",
        db.execute(
            f"DELETE FROM clip WHERE {condition} RETURNING file", values
        ).fetchall(),
    )
    return [_folder(db) / file for (file,) in rows]


def _delete(paths: list[Path]) -> None:
    for path in paths:
        path.unlink(missing_ok=True)


def _refuse_taken(db: sqlite3.Connection, profile: str, clip: Clip) -> None:
    taken = db.execute(
        "SELECT 1 FROM clip WHERE profile = ? AND file <> ? AND (state = ? OR gesture = ?)",
        (profile, clip.file, clip.state, clip.gesture),
    )
    if taken.fetchone() is None:
        return
    raise TakenError(
        f"There is a gesture named {clip.gesture} already."
        if clip.gesture
        else f"The {clip.state} state has a clip of its own already. Delete or move that one first."
    )


def clips_of(profile: str) -> list[Clip]:
    """The clips of the profile's companion. A state that none of them has plays its default."""
    with database() as db:
        rows = cast(
            "list[tuple[str, State | None, str | None]]",
            db.execute(
                "SELECT file, state, gesture FROM clip WHERE profile = ? ORDER BY gesture, state",
                (profile,),
            ).fetchall(),
        )
    return [Clip(*columns) for columns in rows]


def store_clip(
    profile: str, source: BinaryIO, state: State | None, gesture: str | None
) -> None:
    """Keep a copy of the source as a clip of the profile's, in place of its state's last one. Raises
    `TakenError` when another gesture has its name."""
    clip = Clip(uuid4().hex, state, gesture)
    with database() as db:
        folder = _folder(db)
    folder.mkdir(exist_ok=True)
    stored = folder / clip.file
    try:
        _ = source.seek(0)
        with stored.open("xb") as target:
            shutil.copyfileobj(source, target)
        with database() as db:
            replaced = (
                _forget(db, "profile = ? AND state = ?", profile, state)
                if state
                else []
            )
            _refuse_taken(db, profile, clip)
            _ = db.execute(
                "INSERT INTO clip (file, profile, state, gesture) VALUES (?, ?, ?, ?)",
                (clip.file, profile, state, gesture),
            )
    except BaseException:
        with suppress(OSError):
            stored.unlink()
        raise
    _delete(replaced)


def reassign_clip(profile: str, clip: Clip) -> None:
    """Give a clip another state or gesture name. Raises `TakenError` when another clip has it, and
    `MissingClipError` when the profile has no such clip."""
    with database() as db:
        _refuse_taken(db, profile, clip)
        changed = db.execute(
            "UPDATE clip SET state = ?, gesture = ? WHERE profile = ? AND file = ?",
            (clip.state, clip.gesture, profile, clip.file),
        )
        if changed.rowcount == 0:
            raise MissingClipError


def remove_clip(profile: str, file: str) -> None:
    """Delete a clip of the profile's, if it is there. Its state returns to the default."""
    with database() as db:
        removed = _forget(db, "profile = ? AND file = ?", profile, file)
    _delete(removed)


def stored_clip(file: str) -> Path | None:
    """A stored clip's path, or None. Only a recorded name matches, so none leaves the folder."""
    with database() as db:
        found = db.execute("SELECT 1 FROM clip WHERE file = ?", (file,))
        return None if found.fetchone() is None else _folder(db) / file
