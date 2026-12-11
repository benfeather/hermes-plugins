"""The page's own read-only API: each route takes an opaque workspace key, never a Honcho URL or key,
and returns only the fields the page shows."""

import os
from datetime import datetime
from typing import Annotated, ClassVar

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from .config import Workspace, workspaces
from .honcho import Listing, list_all, list_page, segment
from .session import detail, messages_page
from .titles import session_titles

# Honcho names the peer behind each scope with this prefix
SCOPE_PEER_PREFIX = "scope."

router = APIRouter()
NOT_CONFIGURED = (
    "Honcho is not configured: no Hermes profile has a honcho.json host block."
)


def _json(content: object) -> JSONResponse:
    return JSONResponse(content, headers={"Cache-Control": "no-store"})


def _configured() -> list[Workspace]:
    found = workspaces(os.environ)
    if not found:
        raise HTTPException(503, NOT_CONFIGURED)
    return found


def _workspace(key: str) -> Workspace:
    found = next((w for w in _configured() if w.key == key), None)
    if found is None:
        raise HTTPException(404, "No Hermes profile uses this Honcho workspace.")
    return found


@router.get("/workspaces")
def list_workspaces() -> JSONResponse:
    return _json(
        {
            "workspaces": [
                {"key": w.key, "label": w.label, "defaultPeer": w.default_peer}
                for w in _configured()
            ]
        }
    )


@router.get("/peers")
def list_peers(workspace: str, cursor: str | None = None) -> JSONResponse:
    scope = _workspace(workspace)
    page = list_page(scope, Listing("/peers/list"), cursor)
    ids = [item.get("id") for item in page.items]
    return _json(
        {
            "peers": [
                {"id": peer, "default": peer == scope.default_peer}
                for peer in ids
                if isinstance(peer, str)
            ],
            "nextCursor": page.next_cursor,
        }
    )


@router.get("/scopes")
def list_scopes(workspace: str) -> JSONResponse:
    """The scopes (the repositories and machines Hermes joins sessions to) the workspace has."""
    peers = list_all(_workspace(workspace), Listing("/peers/list", {"kind": "scope"}))
    ids = [peer.get("id") for peer in peers]
    return _json(
        {
            "scopes": [
                name.removeprefix(SCOPE_PEER_PREFIX)
                for name in ids
                if isinstance(name, str) and name.startswith(SCOPE_PEER_PREFIX)
            ]
        }
    )


class SessionsQuery(BaseModel):
    """`/sessions`'s query: the workspace and peer, the sidebar's filters, and the page's cursor.

    FastAPI reads a query model only as a route's sole query parameter, so it holds them all.
    """

    model_config: ClassVar[ConfigDict] = ConfigDict(populate_by_name=True)

    workspace: str
    peer: str
    scope: str | None = None
    # The first instant of the sessions' starts and the instant after their last, so the page
    # decides which days its dates name
    start: datetime | None = Field(default=None, validation_alias="from")
    before: datetime | None = None
    q: str | None = None
    cursor: str | None = None


def _session_filters(scope: Workspace, filters: SessionsQuery) -> dict[str, object]:
    """Honcho's list filters for `filters`: a scope as the IDs of its member sessions."""
    created: dict[str, str] = {}
    if filters.start is not None:
        created["gte"] = filters.start.isoformat()
    if filters.before is not None:
        created["lt"] = filters.before.isoformat()
    session_id: dict[str, object] = {}
    if filters.scope:
        members = list_all(
            scope, Listing(f"/scopes/{segment(filters.scope)}/sessions/list")
        )
        session_id["in"] = [m.get("id") for m in members]
    if filters.q:
        session_id["icontains"] = filters.q
    found = {"created_at": created, "id": session_id}
    return {name: value for name, value in found.items() if value}


@router.get("/sessions")
def list_sessions(query: Annotated[SessionsQuery, Query()]) -> JSONResponse:
    """One page of the peer's sessions, newest first, narrowed by the sidebar's filters."""
    scope = _workspace(query.workspace)
    honcho_filters = _session_filters(scope, query)
    listing = Listing(
        f"/peers/{segment(query.peer)}/sessions",
        {"filters": honcho_filters} if honcho_filters else None,
    )
    page = list_page(scope, listing, query.cursor)
    titles = session_titles(scope)
    return _json(
        {
            "sessions": [
                {
                    "id": item.get("id"),
                    "createdAt": item.get("created_at"),
                    "title": titles.get(str(item.get("id"))),
                }
                for item in page.items
            ],
            "nextCursor": page.next_cursor,
        }
    )


@router.get("/session")
def show_session(workspace: str, id: str, cursor: str | None = None) -> JSONResponse:
    """A session's detail with its first page of messages, or with `cursor`, that page alone."""
    scope = _workspace(workspace)
    if cursor:
        return _json(messages_page(scope, id, cursor))
    return _json(detail(scope, id))
