"""A search of a peer's messages, as the Search page runs it: Honcho's peer-scoped message search.

It is the backend's only Honcho call that costs anything (one embedding per query), so the page
sends it only when the user submits a query, and nothing here repeats or caches it.
"""

from datetime import datetime
from typing import ClassVar, Literal

from pydantic import BaseModel, ConfigDict, Field

from .config import Workspace
from .honcho import created_between, post_records, segment
from .search import scope_members
from .titles import session_titles

# The result counts the page offers
Limit = Literal[10, 25, 50, 100]


class MessageSearchQuery(BaseModel):
    """`/search`'s query: the workspace and peer, the text, and the Search page's filters."""

    model_config: ClassVar[ConfigDict] = ConfigDict(populate_by_name=True)

    workspace: str
    peer: str
    q: str = Field(min_length=1)
    session: str | None = None
    scope: str | None = None
    # The first instant of the messages' sending and the instant after their last
    start: datetime | None = Field(default=None, validation_alias="from")
    before: datetime | None = None
    limit: Limit = 25


def _filters(
    workspace: Workspace, query: MessageSearchQuery
) -> dict[str, object] | None:
    """Honcho's search filters for `query`, a scope as its member sessions, or None when the scope
    and session leave no session to search."""
    found = created_between(query.start, query.before)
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
