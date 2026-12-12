"""A peer's dream runs, as the Dreams sidebar lists them, and one run's detail.

Honcho's `dreams/list` filters by peer and start, but not by type or text. So a type or text filter
reads every run of the peer in its direction into an index the backend keeps until the page's next
refresh, and a text filter reads each candidate run's detail once for the conclusions' content.
"""

from collections.abc import Mapping
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime
from functools import partial
from typing import ClassVar, cast

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field

from .conclusion import MAX_CALLS
from .conclusions import Direction
from .config import Workspace
from .honcho import Listing, find, list_all, list_page, segment
from .indexes import EpochIndexes, aware, instant, page_of

LIST_PATH = "/dreams/list"
_PEER_FIELD: dict[Direction, str] = {"about": "observed_id", "made": "observer_id"}


class DreamsQuery(BaseModel):
    """`/dreams`'s query: the workspace and peer, the sidebar's filters, and the page's cursor."""

    model_config: ClassVar[ConfigDict] = ConfigDict(populate_by_name=True)

    workspace: str
    peer: str
    direction: Direction = "about"
    # Honcho's dream type, as `omni` or `card_refresh`
    type: str | None = None
    # The first instant of the runs' starts and the instant after their last
    start: datetime | None = Field(default=None, validation_alias="from")
    before: datetime | None = None
    # Text a conclusion the run created or removed holds, and the refresh epoch the page searches in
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
# Each run's created and removed conclusions' content, case-folded
_texts = EpochIndexes[tuple[Workspace, str], str]()


def _row(item: Mapping[str, object]) -> dict[str, object]:
    return {
        "id": item.get("id"),
        "type": item.get("dream_type"),
        "observer": item.get("observer_id"),
        "observed": item.get("observed_id"),
        "status": item.get("status"),
        "startedAt": item.get("started_at"),
        "created": item.get("created_count"),
        "removed": item.get("removed_count"),
    }


def _listing(query: DreamsQuery, filters: dict[str, object]) -> Listing:
    body: dict[str, object] = {_PEER_FIELD[query.direction]: query.peer}
    if filters:
        body["filters"] = filters
    # Honcho lists runs newest first and takes no `reverse`
    return Listing(LIST_PATH, body, reverse=False)


def _started_between(query: DreamsQuery) -> dict[str, object]:
    started: dict[str, str] = {}
    if query.start is not None:
        started["gte"] = query.start.isoformat()
    if query.before is not None:
        started["lt"] = query.before.isoformat()
    return {"started_at": started} if started else {}


def _build(workspace: Workspace, query: DreamsQuery) -> list[_Entry]:
    entries: list[_Entry] = []
    for item in list_all(workspace, _listing(query, {})):
        started = item.get("started_at")
        if isinstance(started, str):
            entries.append(_Entry(_row(item), instant(started)))
    return entries


def _run(workspace: Workspace, id: str) -> Mapping[str, object]:
    found = find(workspace, f"/dreams/{segment(id)}")
    if found is None:
        raise HTTPException(404, "Honcho has no such dream run.")
    return found


def _records(value: object) -> list[Mapping[str, object]]:
    if not isinstance(value, list):
        return []
    items = cast("list[object]", value)
    return [
        cast("Mapping[str, object]", item) for item in items if isinstance(item, dict)
    ]


def _created_conclusion(change: Mapping[str, object]) -> Mapping[str, object]:
    found = change.get("conclusion")
    return cast("Mapping[str, object]", found) if isinstance(found, dict) else {}


def _text(workspace: Workspace, id: str) -> str:
    run = _run(workspace, id)
    conclusions = [_created_conclusion(c) for c in _records(run.get("created"))]
    conclusions += _records(run.get("removed"))
    contents = (c.get("content") for c in conclusions)
    return "\n".join(c for c in contents if isinstance(c, str)).casefold()


def _search(workspace: Workspace, query: DreamsQuery) -> DreamsPage:
    index = _runs.get(
        (workspace, query.peer, query.direction),
        query.epoch,
        partial(_build, workspace, query),
    )
    start = query.start and aware(query.start)
    before = query.before and aware(query.before)
    candidates = [
        entry.row
        for entry in index
        if (query.type is None or entry.row["type"] == query.type)
        and (start is None or entry.started >= start)
        and (before is None or entry.started < before)
    ]
    text = (query.q or "").strip().casefold()
    if text:
        candidates = _holding(workspace, query.epoch, candidates, text)
    rows, next_cursor = page_of(candidates, query.cursor)
    return DreamsPage(rows, next_cursor)


def _holding(
    workspace: Workspace, epoch: str, rows: list[dict[str, object]], text: str
) -> list[dict[str, object]]:
    """The runs among `rows` whose conclusions hold `text`, each run's content read once an epoch."""

    def content(row: dict[str, object]) -> str:
        id = str(row["id"])
        return _texts.get((workspace, id), epoch, partial(_text, workspace, id))

    with ThreadPoolExecutor(MAX_CALLS) as pool:
        contents = list(pool.map(content, rows))
    return [row for row, held in zip(rows, contents, strict=True) if text in held]


def dreams(workspace: Workspace, query: DreamsQuery) -> DreamsPage:
    """The page at `query.cursor` of the peer's runs in its direction, newest first, narrowed by the
    query's filters, and by text its created and removed conclusions hold, ignoring case."""
    if query.type is not None or (query.q or "").strip():
        return _search(workspace, query)
    page = list_page(workspace, _listing(query, _started_between(query)), query.cursor)
    return DreamsPage([_row(item) for item in page.items], page.next_cursor)


def _ref(found: Mapping[str, object]) -> dict[str, object]:
    """A conclusion a run names: content and level None when it is `unavailable`."""
    return {
        "id": found.get("id"),
        "content": found.get("content"),
        "level": found.get("level"),
        "status": found.get("status"),
        "removedInRun": found.get("removed_in_run"),
    }


def detail(workspace: Workspace, id: str) -> dict[str, object]:
    """The run, the conclusions it created with their premises, and the ones it removed."""
    run = _run(workspace, id)
    return {
        "dream": _row(run)
        | {"trigger": run.get("trigger_reason"), "finishedAt": run.get("finished_at")},
        "created": [
            {
                "conclusion": _ref(_created_conclusion(change)),
                "premises": [_ref(p) for p in _records(change.get("sources"))],
            }
            for change in _records(run.get("created"))
        ],
        "removed": [
            {
                "id": removed.get("id"),
                "content": removed.get("content"),
                "level": removed.get("level"),
                "replacedBy": removed.get("replaced_by"),
            }
            for removed in _records(run.get("removed"))
        ],
    }
