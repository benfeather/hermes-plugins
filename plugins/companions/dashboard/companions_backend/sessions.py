"""Which Hermes session each companion resumes: one current session per profile."""

from typing import cast

from .storage import database


def current_session(profile: str) -> str | None:
    """The stored ID of the profile's current session, or None before its first conversation."""
    with database() as db:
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
