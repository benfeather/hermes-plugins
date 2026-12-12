"""Honcho's paged lists, read a page at a time or whole."""

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Literal

from .config import Workspace
from .honcho import record, records, send

PAGE_SIZE = 50


@dataclass(frozen=True)
class Page:
    """One page of a Honcho list, and the cursor of the next page, or None at the end."""

    items: list[Mapping[str, object]]
    next_cursor: str | None


@dataclass(frozen=True)
class Listing:
    """A Honcho list: the path that pages it, its body (a `POST` list's filters), and its order.

    `method` is `GET` for the few lists Honcho reads that way, as a session's `/peers`. `reverse`
    is Honcho's own flag: most of its lists run oldest first, so by default they are read newest
    first, but its conclusions already run newest first. None sends no flag, for a list whose order
    Honcho fixes.
    """

    path: str
    body: Mapping[str, object] | None = None
    method: Literal["GET", "POST"] = "POST"
    reverse: bool | None = True


def list_page(workspace: Workspace, listing: Listing, cursor: str | None) -> Page:
    """Read one page of `listing`, in cursor mode: `cursor` None reads the first page."""
    query = {"size": str(PAGE_SIZE), "cursor": cursor or ""}
    if listing.reverse is not None:
        query["reverse"] = "true" if listing.reverse else "false"
    page = record(
        send(workspace, listing.method, listing.path, query, listing.body or {})
    )
    next_page = page.get("next_page")
    return Page(
        items=records(page.get("items")),
        next_cursor=next_page if isinstance(next_page, str) and next_page else None,
    )


def list_all(workspace: Workspace, listing: Listing) -> list[Mapping[str, object]]:
    """Read every page of `listing`, for lists the page needs whole."""
    items: list[Mapping[str, object]] = []
    cursor: str | None = None
    while True:
        page = list_page(workspace, listing, cursor)
        items.extend(page.items)
        if page.next_cursor is None:
            return items
        cursor = page.next_cursor
