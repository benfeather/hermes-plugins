"""A peer's sessions, as the Sessions sidebar lists them: a page of Honcho's list, narrowed by the
sidebar's filters, or a page of a search of their titles and summaries."""

from .config import Workspace
from .day_range import DayRangeQuery
from .honcho import segment
from .listing import Listing, list_page
from .search import Search, find, scope_members
from .titles import session_titles


class SessionsQuery(DayRangeQuery):
    """`/sessions`'s query: the workspace and peer, the sidebar's filters, and the page's cursor.

    FastAPI reads a query model only as a route's sole query parameter, so it holds them all.
    """

    workspace: str
    peer: str
    scope: str | None = None
    q: str | None = None
    epoch: str = ""
    cursor: str | None = None


def _honcho_filters(workspace: Workspace, query: SessionsQuery) -> dict[str, object]:
    found = query.days.honcho_filter("created_at")
    if query.scope:
        found["id"] = {"in": sorted(scope_members(workspace, query.scope))}
    return found


def _row(session: object, created_at: object, titles: dict[str, str]) -> object:
    return {"id": session, "createdAt": created_at, "title": titles.get(str(session))}


def _search(workspace: Workspace, query: SessionsQuery, text: str) -> dict[str, object]:
    titles = session_titles(workspace)
    search = Search(
        peer=query.peer,
        text=text,
        epoch=query.epoch,
        scope=query.scope,
        days=query.days,
    )
    page = find(workspace, search, titles, query.cursor)
    return {
        "sessions": [_row(s.id, s.created_at, titles) for s in page.sessions],
        "nextCursor": page.next_cursor,
    }


def sessions(workspace: Workspace, query: SessionsQuery) -> dict[str, object]:
    """The page at `query.cursor` of the peer's sessions, newest first, narrowed by the query's
    filters, each with its Hermes title."""
    if query.q and query.q.strip():
        return _search(workspace, query, query.q.strip())
    filters = _honcho_filters(workspace, query)
    listing = Listing(
        f"/peers/{segment(query.peer)}/sessions",
        {"filters": filters} if filters else None,
    )
    page = list_page(workspace, listing, query.cursor)
    titles = session_titles(workspace)
    return {
        "sessions": [
            _row(item.get("id"), item.get("created_at"), titles) for item in page.items
        ],
        "nextCursor": page.next_cursor,
    }
