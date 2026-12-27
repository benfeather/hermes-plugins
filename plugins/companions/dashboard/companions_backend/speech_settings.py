"""How each profile's companion speaks: the voice the user picked, and whether replies suit speech."""

from typing import cast

from .storage import database, database_to_read


def chosen_voice(profile: str, provider: str) -> str | None:
    """The voice picked for the profile at that TTS provider, or None for the configured one. Each
    provider has its own, since none knows another's voices."""
    with database_to_read() as db:
        found = db.execute(
            "SELECT voice FROM companion_voice WHERE profile = ? AND provider = ?",
            (profile, provider),
        )
        row = cast("tuple[str] | None", found.fetchone())
    return row[0] if row else None


def choose_voice(profile: str, provider: str, voice: str | None) -> None:
    """Pick the profile's voice at that TTS provider. None returns to the configured one."""
    with database() as db:
        if voice is None:
            _ = db.execute(
                "DELETE FROM companion_voice WHERE profile = ? AND provider = ?",
                (profile, provider),
            )
        else:
            _ = db.execute(
                "INSERT OR REPLACE INTO companion_voice VALUES (?, ?, ?)",
                (profile, provider, voice),
            )


def wants_spoken_style(profile: str) -> bool:
    """Whether the profile's companion is asked for spoken-style replies. It is not by default."""
    with database_to_read() as db:
        found = db.execute("SELECT 1 FROM spoken_style WHERE profile = ?", (profile,))
        return found.fetchone() is not None


def set_spoken_style(profile: str, on: bool) -> None:
    """Ask the profile's companion for spoken-style replies, or stop asking, from its next session."""
    with database() as db:
        if on:
            _ = db.execute("INSERT OR IGNORE INTO spoken_style VALUES (?)", (profile,))
        else:
            _ = db.execute("DELETE FROM spoken_style WHERE profile = ?", (profile,))
