"""One conclusion's detail, as `/conclusion` shows it: the conclusion, its premises, and the messages
it and its premises cite, with Honcho's calls for them sent concurrently.

Honcho records cited messages only on explicit conclusions; a derived one cites its premises. So a
derived conclusion's messages are those its premises cite, which is what traces it to its sessions.
"""

from collections.abc import Iterable, Mapping
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from typing import cast

from fastapi import HTTPException

from .config import Workspace
from .honcho import find, segment

# The most Honcho calls one detail has in flight at once
MAX_CALLS = 16
# A cited message: the session it was sent in, and its ID
Cited = tuple[str, str]


def _ids(value: object) -> list[str]:
    if not isinstance(value, list):
        return []
    return [item for item in cast("list[object]", value) if isinstance(item, str)]


def _cited(found: Mapping[str, object]) -> list[Cited]:
    session = found.get("session_id")
    if not isinstance(session, str):
        return []
    return [(session, message) for message in _ids(found.get("source_message_ids"))]


def _conclusion(workspace: Workspace, id: str) -> Mapping[str, object] | None:
    return find(workspace, f"/conclusions/{segment(id)}")


def _premise(id: str, found: Mapping[str, object] | None) -> dict[str, object]:
    """A premise as the detail lists it: content and level None when it is unavailable."""
    found = found or {}
    return {"id": id, "content": found.get("content"), "level": found.get("level")}


def _message(workspace: Workspace, cited: Cited) -> dict[str, object]:
    """A cited message, its sender, text and time None when it is unavailable."""
    session, id = cited
    found = (
        find(workspace, f"/sessions/{segment(session)}/messages/{segment(id)}") or {}
    )
    return {
        "id": id,
        "peer": found.get("peer_id"),
        "content": found.get("content"),
        "sessionId": session,
        "createdAt": found.get("created_at"),
    }


def _unseen(cited: Iterable[Cited], seen: Iterable[Cited]) -> list[Cited]:
    """`cited` in order, without repeats or what `seen` holds."""
    skipped = set(seen)
    return [c for c in dict.fromkeys(cited) if c not in skipped]


def detail(workspace: Workspace, id: str) -> dict[str, object]:
    """The conclusion, its premises in Honcho's order, and the messages it and they cite."""
    found = _conclusion(workspace, id)
    if found is None:
        raise HTTPException(404, "Honcho has no such conclusion.")
    premise_ids = _ids(found.get("source_ids"))
    own = _unseen(_cited(found), [])
    with ThreadPoolExecutor(MAX_CALLS) as pool:
        premises = pool.map(partial(_conclusion, workspace), premise_ids)
        messages = pool.map(partial(_message, workspace), own)
        premises = list(premises)
        theirs = _unseen((c for p in premises if p for c in _cited(p)), own)
        messages = [*messages, *pool.map(partial(_message, workspace), theirs)]
    return {
        "conclusion": {
            "id": found.get("id"),
            "content": found.get("content"),
            "level": found.get("level"),
            "observer": found.get("observer_id"),
            "observed": found.get("observed_id"),
            "sessionId": found.get("session_id"),
            "createdAt": found.get("created_at"),
            "timesDerived": found.get("times_derived"),
        },
        "premises": [
            _premise(*pair) for pair in zip(premise_ids, premises, strict=True)
        ],
        "messages": messages,
    }
