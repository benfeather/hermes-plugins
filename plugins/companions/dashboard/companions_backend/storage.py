"""The plugin's one database, brought up to date as it opens."""

import sqlite3
from collections.abc import Generator
from contextlib import closing, contextmanager
from pathlib import Path
from typing import cast

MIGRATIONS = Path(__file__).parent / "migrations"


def _open() -> sqlite3.Connection:
    """Hermes' own database for the plugin, always under the default root: the backend and the
    session hooks run under different profiles' homes, which `plugin_db` would otherwise follow."""
    from hermes_constants import (
        get_default_hermes_root,
        reset_hermes_home_override,
        set_hermes_home_override,
    )
    from plugins.plugin_storage import plugin_db

    token = set_hermes_home_override(get_default_hermes_root())
    try:
        return plugin_db("companions")
    finally:
        reset_hermes_home_override(token)


def _pending(db: sqlite3.Connection, migrations: Path) -> list[Path]:
    recorded = db.execute(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'applied_migration'"
    )
    applied: set[str] = set()
    if recorded.fetchone() is not None:
        names = cast(
            "list[tuple[str]]",
            db.execute("SELECT name FROM applied_migration").fetchall(),
        )
        applied = {name for (name,) in names}
    return [
        path for path in sorted(migrations.glob("*.sql")) if path.stem not in applied
    ]


def _migrate(db: sqlite3.Connection, migrations: Path) -> None:
    _ = db.execute(
        "CREATE TABLE IF NOT EXISTS applied_migration (name TEXT PRIMARY KEY) STRICT"
    )
    for path in _pending(db, migrations):
        _ = db.executescript(path.read_text())
        _ = db.execute("INSERT INTO applied_migration VALUES (?)", (path.stem,))


@contextmanager
def database(migrations: Path = MIGRATIONS) -> Generator[sqlite3.Connection]:
    """The companions database, with every migration applied, for one transaction that writes: it commits
    when the block ends, rolls back when the block raises, and closes either way."""
    with closing(_open()) as db:
        # The transaction is opened by hand, since sqlite3's own would commit at each migration's script
        db.autocommit = True
        _ = db.execute("BEGIN IMMEDIATE")
        try:
            _migrate(db, migrations)
            yield db
        except BaseException:
            if db.in_transaction:
                _ = db.execute("ROLLBACK")
            raise
        _ = db.execute("COMMIT")


@contextmanager
def database_to_read(
    migrations: Path = MIGRATIONS,
) -> Generator[sqlite3.Connection]:
    """The companions database, with every migration applied, for reads alone: it refuses a write, and
    waits for no other process that writes unless a migration is still to be applied."""
    with closing(_open()) as db:
        if _pending(db, migrations):
            with database(migrations):
                pass
        _ = db.execute("PRAGMA query_only = ON")
        yield db


def files_folder(db: sqlite3.Connection) -> Path:
    """The folder beside the database that holds the files its rows name."""
    main = cast("tuple[int, str, str]", db.execute("PRAGMA database_list").fetchone())
    return Path(main[2]).parent / "files"


def delete_files(paths: list[Path]) -> None:
    """Delete files whose rows are gone, once the transaction that removed them has ended."""
    for path in paths:
        path.unlink(missing_ok=True)
