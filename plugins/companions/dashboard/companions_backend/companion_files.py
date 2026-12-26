"""The files a user gave each profile's companion: one of each kind, kept beside the database."""

import shutil
import sqlite3
from contextlib import suppress
from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO, Literal, cast
from uuid import uuid4

from .storage import database

Kind = Literal["avatar", "backdrop"]


@dataclass(frozen=True)
class CompanionFile:
    """A stored file: its name, which no other file ever has, and what is known of it as JSON."""

    name: str
    media_type: str
    details: str


def _folder(db: sqlite3.Connection) -> Path:
    main = cast("tuple[int, str, str]", db.execute("PRAGMA database_list").fetchone())
    return Path(main[2]).parent / "files"


def _forget(db: sqlite3.Connection, profile: str, kind: Kind) -> list[Path]:
    """Delete the row of a profile's file. The file itself must outlive the transaction, which may
    yet roll back."""
    rows = cast(
        "list[tuple[str]]",
        db.execute(
            "DELETE FROM companion_file WHERE profile = ? AND kind = ? RETURNING file",
            (profile, kind),
        ).fetchall(),
    )
    return [_folder(db) / name for (name,) in rows]


def _delete(paths: list[Path]) -> None:
    for path in paths:
        path.unlink(missing_ok=True)


def files_of(profile: str) -> dict[str, CompanionFile]:
    """The files of the profile's companion, by kind. A kind that is absent has its default."""
    with database() as db:
        rows = cast(
            "list[tuple[str, str, str, str]]",
            db.execute(
                "SELECT kind, file, media_type, details FROM companion_file WHERE profile = ?",
                (profile,),
            ).fetchall(),
        )
    return {kind: CompanionFile(*columns) for kind, *columns in rows}


def store_file(
    profile: str, kind: Kind, source: BinaryIO, media_type: str, details: str
) -> None:
    """Keep a copy of the source as the profile's file of that kind, in place of the last one."""
    name = uuid4().hex
    with database() as db:
        folder = _folder(db)
    folder.mkdir(exist_ok=True)
    stored = folder / name
    try:
        _ = source.seek(0)
        with stored.open("xb") as target:
            shutil.copyfileobj(source, target)
        with database() as db:
            replaced = _forget(db, profile, kind)
            _ = db.execute(
                "INSERT INTO companion_file VALUES (?, ?, ?, ?, ?)",
                (profile, kind, name, media_type, details),
            )
    except BaseException:
        with suppress(OSError):
            stored.unlink()
        raise
    _delete(replaced)


def remove_file(profile: str, kind: Kind) -> None:
    """Return the profile to the default of that kind, deleting its own file if it has one."""
    with database() as db:
        removed = _forget(db, profile, kind)
    _delete(removed)


def stored_file(name: str) -> tuple[Path, str] | None:
    """A stored file's path and media type, or None. Only a recorded name matches, so none leaves the
    folder."""
    with database() as db:
        found = db.execute(
            "SELECT media_type FROM companion_file WHERE file = ?", (name,)
        )
        row = cast("tuple[str] | None", found.fetchone())
        return (_folder(db) / name, row[0]) if row else None
