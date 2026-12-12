"""Hermes chat titles for Honcho sessions: Honcho's Hermes plugin names each session by its Hermes
session ID, sanitised, and Hermes keeps each chat's title in its profile's `state.db`."""

import hashlib
import re
from collections.abc import Mapping
from pathlib import Path

from .config import Workspace

# Honcho's limit on a session ID, and the length of the hash Hermes' Honcho plugin ends a cut one with
_MAX_ID_LENGTH = 100
_HASH_LENGTH = 8
_UNSAFE = re.compile(r"[^a-zA-Z0-9_-]+")


def honcho_session_id(hermes_id: str) -> str:
    """The Honcho session ID Hermes' Honcho plugin gives the Hermes session `hermes_id`."""
    slug = _UNSAFE.sub("-", hermes_id).strip("-")
    if len(slug) <= _MAX_ID_LENGTH:
        return slug
    digest = hashlib.sha256(hermes_id.encode()).hexdigest()[:_HASH_LENGTH]
    return f"{slug[: _MAX_ID_LENGTH - _HASH_LENGTH - 1].rstrip('-')}-{digest}"


def profile_titles(home: Path) -> Mapping[str, str]:
    """Every titled chat in the profile at `home`, by Hermes session ID, read through Hermes' own
    read-only reader of its `state.db`; none when the profile has no store or Hermes is absent."""
    if not (home / "state.db").is_file():
        return {}
    try:
        from persistence.conversation.sessions import SessionQuery, SessionWindow
        from persistence.core.errors import PersistenceError
        from persistence_assembly import open_persistence_reader
    except ImportError:
        return {}
    query = SessionQuery(
        include_children=True,
        include_archived=True,
        include_hidden=True,
        include_subagents=True,
    )
    try:
        with open_persistence_reader(home) as reader:
            entries = reader.sessions.list_sessions(
                query,
                SessionWindow(limit=None),
                compact_rows=True,
                include_preview=False,
            )
    except PersistenceError:
        return {}
    titles: dict[str, str] = {}
    for entry in entries:
        title = entry.session.title
        if title:
            # A compression chain keeps its root's Honcho session, and lists as its tip
            titles[entry.lineage_root_id or entry.session.session_id] = title
    return titles


def session_titles(workspace: Workspace) -> dict[str, str]:
    """The Hermes title of each Honcho session in `workspace` that one of its profiles knows."""
    return {
        honcho_session_id(hermes_id): title
        for home in workspace.homes
        for hermes_id, title in profile_titles(home).items()
    }
