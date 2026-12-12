"""Finding a peer's sessions by text: the Hermes title of each, or either of its summaries.

Honcho cannot search summaries, so a peer's first search reads every one of its sessions'
summaries, concurrently, into an index the backend keeps until the page's next refresh. Titles are
matched in Hermes' own database, read afresh each time.
"""

import threading
from collections.abc import Callable, Mapping
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime
from functools import partial

from .config import Workspace
from .honcho import Listing, list_all, segment
from .indexes import EpochIndexes, aware, instant, page_of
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


_indexes = EpochIndexes[tuple[Workspace, str], _Index]()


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
            _Entry(f, instant(f.created_at), text)
            for f, text in zip(found, texts, strict=True)
        ]
    )


def scope_members(workspace: Workspace, scope: str) -> frozenset[str]:
    """The IDs of the sessions Hermes joined to the scope `scope`."""
    rows = list_all(workspace, Listing(f"/scopes/{segment(scope)}/sessions/list"))
    return frozenset(m for row in rows if isinstance(m := row.get("id"), str))


def find(
    workspace: Workspace,
    search: Search,
    titles: Mapping[str, str],
    cursor: str | None,
) -> FoundPage:
    """The page at `cursor` of the peer's sessions whose title (from `titles`) or summaries hold
    the search's text, ignoring case, and that pass its other filters."""
    index = _indexes.get(
        (workspace, search.peer), search.epoch, partial(_build, workspace, search.peer)
    )
    text = search.text.casefold()
    scope = search.scope
    members = (
        index.scope_members(scope, lambda: scope_members(workspace, scope))
        if scope
        else None
    )
    start = search.start and aware(search.start)
    before = search.before and aware(search.before)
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
    sessions, next_cursor = page_of(matched, cursor)
    return FoundPage(sessions=sessions, next_cursor=next_cursor)
