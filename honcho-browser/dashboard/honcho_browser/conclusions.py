"""A peer's conclusions, as the Conclusions sidebar lists them: Honcho's free list, narrowed by its
own filters, and searched by text from an index of the peer's conclusions in one direction.

Honcho's `conclusions/query` costs an embedding call, so text is matched here instead: a peer's
first search in a direction reads every page of its conclusions into an index the backend keeps
until the page's next refresh.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime
from functools import partial
from typing import Literal

from .config import Workspace
from .day_range import DayRangeQuery
from .indexes import EpochIndexes, instant, page_of
from .listing import Listing, list_all, list_page

LIST_PATH = "/conclusions/list"
# Which of a conclusion's peers the sidebar's peer is: the one it is about, or the one who made it
Direction = Literal["about", "made"]
Level = Literal["explicit", "deductive", "inductive", "contradiction"]
_PEER_FIELD: dict[Direction, str] = {"about": "observed_id", "made": "observer_id"}


class ConclusionsQuery(DayRangeQuery):
    """`/conclusions`'s query: the workspace and peer, the sidebar's filters, and the page's cursor."""

    workspace: str
    peer: str
    direction: Direction = "about"
    level: Level | None = None
    session: str | None = None
    q: str | None = None
    epoch: str = ""
    cursor: str | None = None


@dataclass(frozen=True)
class ConclusionsPage:
    """One page of conclusions as the sidebar shows them, and the next page's cursor, if any."""

    conclusions: list[dict[str, object]]
    next_cursor: str | None


@dataclass(frozen=True)
class _Entry:
    row: dict[str, object]
    made: datetime
    text: str


_indexes = EpochIndexes[tuple[Workspace, str, Direction], list[_Entry]]()


def _row(item: Mapping[str, object]) -> dict[str, object]:
    return {
        "id": item.get("id"),
        "content": item.get("content"),
        "level": item.get("level"),
        "observer": item.get("observer_id"),
        "observed": item.get("observed_id"),
        "sessionId": item.get("session_id"),
        "createdAt": item.get("created_at"),
    }


def _peer_listing(query: ConclusionsQuery, filters: dict[str, object]) -> Listing:
    peer = {_PEER_FIELD[query.direction]: query.peer}
    return Listing(LIST_PATH, {"filters": peer | filters}, reverse=False)


def _honcho_filters(query: ConclusionsQuery) -> dict[str, object]:
    found = query.days.honcho_filter("created_at")
    if query.level is not None:
        found["level"] = query.level
    if query.session:
        found["session_id"] = query.session
    return found


def _build(workspace: Workspace, query: ConclusionsQuery) -> list[_Entry]:
    entries: list[_Entry] = []
    for item in list_all(workspace, _peer_listing(query, {})):
        content, made = item.get("content"), item.get("created_at")
        if isinstance(content, str) and isinstance(made, str):
            entries.append(_Entry(_row(item), instant(made), content.casefold()))
    return entries


def _search(
    workspace: Workspace, query: ConclusionsQuery, text: str
) -> ConclusionsPage:
    key = (workspace, query.peer, query.direction)
    index = _indexes.get(key, query.epoch, partial(_build, workspace, query))
    days = query.days
    matched = [
        entry.row
        for entry in index
        if text in entry.text
        and (query.level is None or entry.row["level"] == query.level)
        and (not query.session or entry.row["sessionId"] == query.session)
        and days.holds(entry.made)
    ]
    rows, next_cursor = page_of(matched, query.cursor)
    return ConclusionsPage(rows, next_cursor)


def conclusions(workspace: Workspace, query: ConclusionsQuery) -> ConclusionsPage:
    """The page at `query.cursor` of the peer's conclusions in its direction, newest first,
    narrowed by the query's filters and holding its text, ignoring case."""
    text = (query.q or "").strip().casefold()
    if text:
        return _search(workspace, query, text)
    page = list_page(
        workspace, _peer_listing(query, _honcho_filters(query)), query.cursor
    )
    return ConclusionsPage([_row(item) for item in page.items], page.next_cursor)
