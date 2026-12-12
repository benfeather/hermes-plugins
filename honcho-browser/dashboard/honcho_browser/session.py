"""One session's detail, as `/session` shows it: its start, summaries, members and messages, with
Honcho's calls for it sent concurrently."""

from collections.abc import Mapping
from concurrent.futures import ThreadPoolExecutor
from functools import partial

from fastapi import HTTPException

from .config import Workspace
from .honcho import get, segment
from .json_shapes import as_object
from .listing import Listing, list_all, list_page

DETAIL_CALLS = 4


def messages_page(
    workspace: Workspace, session: str, cursor: str | None
) -> dict[str, object]:
    """One page of the session's messages, oldest first, and the next page's cursor."""
    listing = Listing(f"/sessions/{segment(session)}/messages/list", reverse=False)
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


def _summary(summaries: Mapping[str, object], name: str) -> str | None:
    summary = as_object(summaries.get(name))
    if summary is None:
        return None
    content = summary.get("content")
    return content if isinstance(content, str) else None


def summaries(workspace: Workspace, session: str) -> dict[str, str | None]:
    """The session's short and long summaries, each None until Honcho has written it."""
    found = get(workspace, f"/sessions/{segment(session)}/summaries")
    return {
        "short": _summary(found, "short_summary"),
        "long": _summary(found, "long_summary"),
    }


def summaries_of(
    workspace: Workspace, sessions: list[str], calls: int
) -> list[dict[str, str | None]]:
    """Each session's `summaries`, in order, read at most `calls` at a time."""
    with ThreadPoolExecutor(max(calls, 1)) as pool:
        return list(pool.map(partial(summaries, workspace), sessions))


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
        written = pool.submit(summaries, workspace, session)
        members = pool.submit(
            list_all, workspace, Listing(f"{path}/peers", method="GET")
        )
        messages = pool.submit(messages_page, workspace, session, None)
        found = row.result()
        return {
            "session": {"id": found.get("id"), "createdAt": found.get("created_at")},
            "summaries": written.result(),
            "members": [member.get("id") for member in members.result()],
            **messages.result(),
        }
