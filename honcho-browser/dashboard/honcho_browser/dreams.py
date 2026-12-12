"""A peer's dream runs, as the Dreams sidebar lists them.

Honcho's `dreams/list` filters by peer and start, but not by type or text. So a type or text filter
reads every run of the peer in its direction into an index the backend keeps until the page's next
refresh, and a text filter reads each candidate run's detail once for the conclusions' content.
"""

from dataclasses import dataclass
from datetime import datetime
from functools import partial

from .conclusions import Direction
from .config import Workspace
from .day_range import DayRangeQuery
from .dream import holding, row
from .indexes import EpochIndexes, instant, page_of
from .listing import Listing, list_all, list_page

LIST_PATH = "/dreams/list"
_PEER_FIELD: dict[Direction, str] = {"about": "observed_id", "made": "observer_id"}


class DreamsQuery(DayRangeQuery):
    """`/dreams`'s query: the workspace and peer, the sidebar's filters, and the page's cursor."""

    workspace: str
    peer: str
    direction: Direction = "about"
    # Honcho's dream type, as `omni` or `card_refresh`
    type: str | None = None
    q: str | None = None
    epoch: str = ""
    cursor: str | None = None


@dataclass(frozen=True)
class DreamsPage:
    """One page of runs as the sidebar shows them, and the next page's cursor, if any."""

    dreams: list[dict[str, object]]
    next_cursor: str | None


@dataclass(frozen=True)
class _Entry:
    row: dict[str, object]
    started: datetime


_runs = EpochIndexes[tuple[Workspace, str, Direction], list[_Entry]]()


def _listing(query: DreamsQuery, filters: dict[str, object]) -> Listing:
    body: dict[str, object] = {_PEER_FIELD[query.direction]: query.peer}
    if filters:
        body["filters"] = filters
    # Honcho lists runs newest first, whatever the flag says
    return Listing(LIST_PATH, body, reverse=None)


def _build(workspace: Workspace, query: DreamsQuery) -> list[_Entry]:
    entries: list[_Entry] = []
    for item in list_all(workspace, _listing(query, {})):
        started = item.get("started_at")
        if isinstance(started, str):
            entries.append(_Entry(row(item), instant(started)))
    return entries


def _search(workspace: Workspace, query: DreamsQuery) -> DreamsPage:
    index = _runs.get(
        (workspace, query.peer, query.direction),
        query.epoch,
        partial(_build, workspace, query),
    )
    days = query.days
    candidates = [
        entry.row
        for entry in index
        if (query.type is None or entry.row["type"] == query.type)
        and days.holds(entry.started)
    ]
    text = (query.q or "").strip().casefold()
    if text:
        candidates = holding(workspace, query.epoch, candidates, text)
    rows, next_cursor = page_of(candidates, query.cursor)
    return DreamsPage(rows, next_cursor)


def dreams(workspace: Workspace, query: DreamsQuery) -> DreamsPage:
    """The page at `query.cursor` of the peer's runs in its direction, newest first, narrowed by the
    query's filters, and by text its created and removed conclusions hold, ignoring case."""
    if query.type is not None or (query.q or "").strip():
        return _search(workspace, query)
    page = list_page(
        workspace, _listing(query, query.days.honcho_filter("started_at")), query.cursor
    )
    return DreamsPage([row(item) for item in page.items], page.next_cursor)
