"""Finding a peer's sessions by text: the Hermes title of each, or either of its summaries.

Honcho cannot search summaries, so a peer's first search reads every one of its sessions'
summaries, concurrently, into an index the backend keeps until the page's next refresh. Titles are
matched in Hermes' own database, read afresh each time.
"""

from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime
from functools import partial

from .config import Workspace
from .day_range import DayRange
from .honcho import segment
from .indexes import EpochIndexes, instant, page_of
from .listing import Listing, list_all
from .session import summaries_of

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
    days: DayRange = field(default_factory=DayRange)


@dataclass(frozen=True)
class FoundPage:
    """One page of what a search found, newest first, and the next page's cursor, if any."""

    sessions: list[Found]
    next_cursor: str | None


@dataclass(frozen=True)
class _Entry:
    found: Found
    start: datetime
    # Both summaries, joined and case-folded for matching
    folded_summaries: str


_indexes = EpochIndexes[tuple[Workspace, str], list[_Entry]]()
_members = EpochIndexes[tuple[Workspace, str], frozenset[str]]()


def _build(workspace: Workspace, peer: str) -> list[_Entry]:
    rows = list_all(workspace, Listing(f"/peers/{segment(peer)}/sessions"))
    found = [
        Found(id=session, created_at=start)
        for row in rows
        if isinstance(session := row.get("id"), str)
        and isinstance(start := row.get("created_at"), str)
    ]
    written = summaries_of(workspace, [f.id for f in found], SUMMARY_CALLS)
    texts = [
        "\n".join(text for text in both.values() if text).casefold() for both in written
    ]
    return [
        _Entry(f, instant(f.created_at), text)
        for f, text in zip(found, texts, strict=True)
    ]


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
        _members.get(
            (workspace, scope), search.epoch, partial(scope_members, workspace, scope)
        )
        if scope
        else None
    )
    matched = [
        entry.found
        for entry in index
        if (
            text in entry.folded_summaries
            or text in titles.get(entry.found.id, "").casefold()
        )
        and (members is None or entry.found.id in members)
        and search.days.holds(entry.start)
    ]
    sessions, next_cursor = page_of(matched, cursor)
    return FoundPage(sessions=sessions, next_cursor=next_cursor)
