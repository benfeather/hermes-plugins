"""Which Hermes session each companion resumes: one current session per profile."""

from typing import cast

from .storage import database, database_to_read


def current_session(profile: str) -> str | None:
    """The stored ID of the profile's current session, or None before its first conversation."""
    with database_to_read() as db:
        found = db.execute(
            "SELECT session_id FROM current_session WHERE profile = ?", (profile,)
        )
        row = cast("tuple[str] | None", found.fetchone())
    return row[0] if row else None


def set_current_session(profile: str, session_id: str | None) -> None:
    """Make that session the profile's current one. None leaves it without one, so its next message
    starts another."""
    with database() as db:
        if session_id is None:
            _ = db.execute("DELETE FROM current_session WHERE profile = ?", (profile,))
        else:
            _ = db.execute(
                "INSERT INTO current_session VALUES (?, ?) "
                + "ON CONFLICT (profile) DO UPDATE SET session_id = excluded.session_id",
                (profile, session_id),
            )


def record_companion_session(session_id: str) -> None:
    """Remember that a session is a companion's, also once it is no profile's current one."""
    with database() as db:
        _ = db.execute(
            "INSERT OR IGNORE INTO companion_session VALUES (?)", (session_id,)
        )


def is_companion_session(session_id: str) -> bool:
    """Whether the session's prompt has the companions' section."""
    with database_to_read() as db:
        found = db.execute(
            "SELECT 1 FROM companion_session WHERE session_id = ?", (session_id,)
        )
        return found.fetchone() is not None
