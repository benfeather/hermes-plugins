"""The page's own read-only API: each route takes an opaque workspace key, never a Honcho URL or key,
and returns only the fields the page shows."""

import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from functools import partial
from typing import Annotated, ClassVar

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from .conclusion import detail as conclusion_detail
from .conclusions import ConclusionsQuery, conclusions
from .config import Workspace, workspaces
from .dreams import DreamsQuery, dreams
from .dreams import detail as dream_detail
from .honcho import PAGE_SIZE, Listing, created_between, list_all, list_page, segment
from .message_search import MessageSearchQuery, search_messages
from .profile import profile
from .search import Search, find, scope_members
from .session import detail, messages_page, summaries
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
    # Text a session's title or summaries hold, and the refresh epoch the page searches in
    q: str | None = None
    epoch: str = ""
    cursor: str | None = None


def _session_filters(scope: Workspace, filters: SessionsQuery) -> dict[str, object]:
    """Honcho's list filters for `filters`: a scope as the IDs of its member sessions."""
    found = created_between(filters.start, filters.before)
    if filters.scope:
        found["id"] = {"in": sorted(scope_members(scope, filters.scope))}
    return found


def _row(session: object, created_at: object, titles: dict[str, str]) -> object:
    return {"id": session, "createdAt": created_at, "title": titles.get(str(session))}


def _search(scope: Workspace, query: SessionsQuery, text: str) -> JSONResponse:
    titles = session_titles(scope)
    search = Search(
        peer=query.peer,
        text=text,
        epoch=query.epoch,
        scope=query.scope,
        start=query.start,
        before=query.before,
    )
    page = find(scope, search, titles, query.cursor)
    return _json(
        {
            "sessions": [_row(s.id, s.created_at, titles) for s in page.sessions],
            "nextCursor": page.next_cursor,
        }
    )


@router.get("/sessions")
def list_sessions(query: Annotated[SessionsQuery, Query()]) -> JSONResponse:
    """One page of the peer's sessions, newest first, narrowed by the sidebar's filters."""
    scope = _workspace(query.workspace)
    if query.q and query.q.strip():
        return _search(scope, query, query.q.strip())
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
                _row(item.get("id"), item.get("created_at"), titles)
                for item in page.items
            ],
            "nextCursor": page.next_cursor,
        }
    )


@router.get("/summaries")
def list_summaries(
    workspace: str, id: Annotated[list[str], Query(max_length=PAGE_SIZE)]
) -> JSONResponse:
    """The short summaries of a page of sessions, as their rows show them, read concurrently."""
    scope = _workspace(workspace)
    with ThreadPoolExecutor(max(len(id), 1)) as pool:
        found = list(pool.map(partial(summaries, scope), id))
    return _json(
        {
            "summaries": [
                {"id": session, "short": written["short"]}
                for session, written in zip(id, found, strict=True)
            ]
        }
    )


@router.get("/session")
def show_session(workspace: str, id: str, cursor: str | None = None) -> JSONResponse:
    """A session's detail with its first page of messages, or with `cursor`, that page alone."""
    scope = _workspace(workspace)
    if cursor:
        return _json(messages_page(scope, id, cursor))
    return _json(detail(scope, id))


@router.get("/conclusions")
def list_conclusions(query: Annotated[ConclusionsQuery, Query()]) -> JSONResponse:
    """One page of the peer's conclusions, newest first, narrowed by the sidebar's filters."""
    page = conclusions(_workspace(query.workspace), query)
    return _json({"conclusions": page.conclusions, "nextCursor": page.next_cursor})


@router.get("/conclusion")
def show_conclusion(workspace: str, id: str) -> JSONResponse:
    """A conclusion with its premises and the messages it and its premises cite."""
    return _json(conclusion_detail(_workspace(workspace), id))


@router.get("/dreams")
def list_dreams(query: Annotated[DreamsQuery, Query()]) -> JSONResponse:
    """One page of the peer's dream runs, newest first, narrowed by the sidebar's filters."""
    page = dreams(_workspace(query.workspace), query)
    return _json({"dreams": page.dreams, "nextCursor": page.next_cursor})


@router.get("/dream")
def show_dream(workspace: str, id: str) -> JSONResponse:
    """A dream run with the conclusions it created, their premises, and those it removed."""
    return _json(dream_detail(_workspace(workspace), id))


@router.get("/search")
def find_messages(query: Annotated[MessageSearchQuery, Query()]) -> JSONResponse:
    """The peer's messages that best match a submitted query, within the Search page's filters."""
    return _json({"messages": search_messages(_workspace(query.workspace), query)})


@router.get("/profile")
def show_profile(workspace: str, peer: str) -> JSONResponse:
    """The peer's own card and its representation."""
    return _json(profile(_workspace(workspace), peer))
