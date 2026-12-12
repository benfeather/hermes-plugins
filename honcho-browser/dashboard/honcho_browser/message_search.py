"""A search of a peer's messages, as the Search page runs it: Honcho's peer-scoped message search.

It is the backend's only Honcho call that costs anything (one embedding per query), so the page
sends it only when the user submits a query, and nothing here repeats or caches it.
"""

from pydantic import Field

from .config import Workspace
from .day_range import DayRangeQuery
from .honcho import post_records, segment
from .search import scope_members
from .titles import session_titles


class MessageSearchQuery(DayRangeQuery):
    """`/search`'s query: the workspace and peer, the text, and the Search page's filters."""

    workspace: str
    peer: str
    q: str = Field(min_length=1)
    session: str | None = None
    scope: str | None = None
    # How many results to return, within Honcho's own bounds
    limit: int = Field(ge=1, le=100)


def _filters(
    workspace: Workspace, query: MessageSearchQuery
) -> dict[str, object] | None:
    found = query.days.honcho_filter("created_at")
    sessions = sorted(scope_members(workspace, query.scope)) if query.scope else None
    if query.session:
        if sessions is not None and query.session not in sessions:
            return None
        found["session_id"] = query.session
    elif sessions is not None:
        if not sessions:
            return None
        found["session_id"] = {"in": sessions}
    return found


def search_messages(
    workspace: Workspace, query: MessageSearchQuery
) -> list[dict[str, object]]:
    """The peer's messages that best match the query's text, in Honcho's order of relevance, each
    with its session's Hermes title, if any."""
    filters = _filters(workspace, query)
    if filters is None:
        return []
    body: dict[str, object] = {"query": query.q, "limit": query.limit}
    if filters:
        body["filters"] = filters
    found = post_records(workspace, f"/peers/{segment(query.peer)}/search", body)
    titles = session_titles(workspace)
    return [
        {
            "id": item.get("id"),
            "peer": item.get("peer_id"),
            "content": item.get("content"),
            "sessionId": item.get("session_id"),
            "title": titles.get(str(item.get("session_id"))),
            "createdAt": item.get("created_at"),
        }
        for item in found
    ]
