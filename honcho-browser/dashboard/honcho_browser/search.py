"""Finding a peer's sessions by text: the Hermes title of each, or either of its summaries.

Honcho cannot search summaries, so a peer's first search reads every one of its sessions'
summaries, concurrently, into an index the backend keeps until the page's next refresh. Titles are
matched in Hermes' own database, read afresh each time.
"""

import threading
from collections.abc import Callable, Mapping
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import UTC, datetime
from functools import partial

from fastapi import HTTPException

from .config import Workspace
from .honcho import PAGE_SIZE, Listing, list_all, segment
from .session import summaries

# How many sessions' summaries the index reads at once
SUMMARY_CALLS = 8


@dataclass(frozen=True)
class Found:
    """A session a search found: its ID and its start, as Honcho gives it."""

    id: str
    created_at: str


@dataclass(frozen=True)
class Search:
    """A search of a peer's sessions: the text, the sidebar's other filters, and the refresh
    `epoch` the page is in, which keeps its index until the epoch changes."""

    peer: str
    text: str
    epoch: str
    scope: str | None = None
    start: datetime | None = None
    before: datetime | None = None


@dataclass(frozen=True)
class FoundPage:
    """One page of what a search found, newest first, and the next page's cursor, if any."""

    sessions: list[Found]
    next_cursor: str | None


@dataclass(frozen=True)
class _Entry:
    found: Found
    start: datetime
    # Both summaries, case-folded, so a search compares them as they are
    summaries: str


@dataclass
class _Index:
    """A peer's sessions, newest first, with their summaries, and each scope's members once asked."""

    entries: list[_Entry]
    members: dict[str, frozenset[str]] = field(default_factory=dict)
    lock: threading.Lock = field(default_factory=threading.Lock)

    def scope_members(
        self, scope: str, read: Callable[[], frozenset[str]]
    ) -> frozenset[str]:
        with self.lock:
            if scope not in self.members:
                self.members[scope] = read()
            return self.members[scope]


_indexes: dict[tuple[Workspace, str], tuple[str, Future[_Index]]] = {}
_indexes_lock = threading.Lock()


def _instant(value: str) -> datetime:
    return _aware(datetime.fromisoformat(value))


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def _build(workspace: Workspace, peer: str) -> _Index:
    rows = list_all(workspace, Listing(f"/peers/{segment(peer)}/sessions"))
    found = [
        Found(id=session, created_at=start)
        for row in rows
        if isinstance(session := row.get("id"), str)
        and isinstance(start := row.get("created_at"), str)
    ]
    with ThreadPoolExecutor(SUMMARY_CALLS) as pool:
        written = pool.map(partial(summaries, workspace), [f.id for f in found])
        texts = [
            "\n".join(text for text in both.values() if text).casefold()
            for both in written
        ]
    return _Index(
        [
            _Entry(f, _instant(f.created_at), text)
            for f, text in zip(found, texts, strict=True)
        ]
    )


def _index(workspace: Workspace, peer: str, epoch: str) -> _Index:
    """The peer's index for `epoch`, built by the first caller to ask while the others wait."""
    key = (workspace, peer)
    with _indexes_lock:
        held = _indexes.get(key)
        building = held is None or held[0] != epoch
        if held is None or building:
            held = (epoch, Future[_Index]())
            _indexes[key] = held
    future = held[1]
    if building:
        try:
            future.set_result(_build(workspace, peer))
        except BaseException as error:
            # The next search builds the index again, and those waiting on this build see why it failed
            future.set_exception(error)
            with _indexes_lock:
                if _indexes.get(key) is held:
                    del _indexes[key]
            raise
    return future.result()


def scope_members(workspace: Workspace, scope: str) -> frozenset[str]:
    """The IDs of the sessions Hermes joined to the scope `scope`."""
    rows = list_all(workspace, Listing(f"/scopes/{segment(scope)}/sessions/list"))
    return frozenset(m for row in rows if isinstance(m := row.get("id"), str))


def _offset(cursor: str | None) -> int:
    if not cursor:
        return 0
    if not cursor.isdigit():
        raise HTTPException(400, "This search has no such page.")
    return int(cursor)


def find(
    workspace: Workspace,
    search: Search,
    titles: Mapping[str, str],
    cursor: str | None,
) -> FoundPage:
    """The page at `cursor` of the peer's sessions whose title (from `titles`) or summaries hold
    the search's text, ignoring case, and that pass its other filters."""
    index = _index(workspace, search.peer, search.epoch)
    text = search.text.casefold()
    scope = search.scope
    members = (
        index.scope_members(scope, lambda: scope_members(workspace, scope))
        if scope
        else None
    )
    start = search.start and _aware(search.start)
    before = search.before and _aware(search.before)
    matched = [
        entry.found
        for entry in index.entries
        if (
            text in entry.summaries or text in titles.get(entry.found.id, "").casefold()
        )
        and (members is None or entry.found.id in members)
        and (start is None or entry.start >= start)
        and (before is None or entry.start < before)
    ]
    offset = _offset(cursor)
    end = offset + PAGE_SIZE
    return FoundPage(
        sessions=matched[offset:end],
        next_cursor=str(end) if end < len(matched) else None,
    )
