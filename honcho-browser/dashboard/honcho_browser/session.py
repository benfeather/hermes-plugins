"""One session's detail, as `/session` shows it: its start, summaries, members and messages, with
Honcho's calls for it sent concurrently."""

from collections.abc import Mapping
from concurrent.futures import ThreadPoolExecutor
from typing import cast

from fastapi import HTTPException

from .config import Workspace
from .honcho import Listing, get, list_all, list_page, segment

# The session's own row, its summaries, its members and its first messages
DETAIL_CALLS = 4


def messages_page(
    workspace: Workspace, session: str, cursor: str | None
) -> dict[str, object]:
    """One page of the session's messages, oldest first, and the next page's cursor."""
    listing = Listing(f"/sessions/{segment(session)}/messages/list", newest_first=False)
    page = list_page(workspace, listing, cursor)
    return {
        "messages": [
            {
                "id": item.get("id"),
                "peer": item.get("peer_id"),
                "content": item.get("content"),
                "createdAt": item.get("created_at"),
            }
            for item in page.items
        ],
        "nextCursor": page.next_cursor,
    }


def _summary(summaries: Mapping[str, object], name: str) -> object:
    summary = summaries.get(name)
    if not isinstance(summary, dict):
        return None
    return cast("dict[str, object]", summary).get("content")


def _row(workspace: Workspace, session: str) -> Mapping[str, object]:
    page = list_page(
        workspace, Listing("/sessions/list", {"filters": {"id": session}}), None
    )
    if not page.items:
        raise HTTPException(404, "Honcho has no such session.")
    return page.items[0]


def detail(workspace: Workspace, session: str) -> dict[str, object]:
    """The session's start, short and long summaries, member peers and first page of messages."""
    path = f"/sessions/{segment(session)}"
    with ThreadPoolExecutor(DETAIL_CALLS) as pool:
        row = pool.submit(_row, workspace, session)
        summaries = pool.submit(get, workspace, f"{path}/summaries")
        members = pool.submit(
            list_all, workspace, Listing(f"{path}/peers", method="GET")
        )
        messages = pool.submit(messages_page, workspace, session, None)
        found = row.result()
        return {
            "session": {"id": found.get("id"), "createdAt": found.get("created_at")},
            "summaries": {
                "short": _summary(summaries.result(), "short_summary"),
                "long": _summary(summaries.result(), "long_summary"),
            },
            "members": [member.get("id") for member in members.result()],
            **messages.result(),
        }
