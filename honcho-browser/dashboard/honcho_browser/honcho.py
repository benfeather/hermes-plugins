"""Read-only calls to Honcho's `/v3` REST API, through the standard library alone.

Honcho's SDK sends a get-or-create `POST` from `Honcho(...)`, `peer()` and `session()`, so the
backend speaks HTTP itself, and only through the calls this module offers.
"""

import json
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime
from http.client import HTTPResponse
from typing import Literal, cast

from fastapi import HTTPException

from .config import Workspace

PAGE_SIZE = 50
TIMEOUT_SECONDS = 10
EXPIRED = "Honcho credentials expired; use Hermes to refresh."
UNREACHABLE = "Honcho is unreachable."
MALFORMED = "Honcho sent a response the page cannot read."


@dataclass(frozen=True)
class Page:
    """One page of a Honcho list, and the cursor of the next page, or None at the end."""

    items: list[Mapping[str, object]]
    next_cursor: str | None


class Missing(HTTPException):
    """Honcho's 404: the record a path names is not there."""


def _failure(error: OSError) -> HTTPException:
    """Honcho's failures, as the page reports them: never Honcho's own 401, which the Webapp would
    take as its own sign-in expiring."""
    if isinstance(error, urllib.error.HTTPError):
        # An error answer holds its response open until closed
        error.close()
        if error.code == 401:
            return HTTPException(502, EXPIRED)
        if error.code == 404:
            return Missing(502, "Honcho answered 404.")
        return HTTPException(502, f"Honcho answered {error.code}.")
    return HTTPException(502, UNREACHABLE)


def _send(
    workspace: Workspace,
    method: Literal["GET", "POST"],
    path: str,
    query: Mapping[str, str],
    body: object = None,
) -> object:
    url = f"{workspace.base_url}/v3/workspaces/{segment(workspace.name)}{path}?{urllib.parse.urlencode(query)}"
    headers = {"Accept": "application/json"}
    data = None
    if method == "POST":
        headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode()
    if workspace.api_key:
        headers["Authorization"] = f"Bearer {workspace.api_key}"
    request = urllib.request.Request(url, data, headers, method=method)
    try:
        with cast(
            "HTTPResponse", urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS)
        ) as response:
            return cast("object", json.load(response))
    except OSError as error:
        raise _failure(error) from None
    except ValueError:
        raise HTTPException(502, MALFORMED) from None


def _record(data: object) -> dict[str, object]:
    if not isinstance(data, dict):
        raise HTTPException(502, MALFORMED)
    return cast("dict[str, object]", data)


def get(workspace: Workspace, path: str) -> Mapping[str, object]:
    """Read the record Honcho's `GET <path>` returns (as a session's `/summaries`)."""
    return _record(_send(workspace, "GET", path, {}))


def post(
    workspace: Workspace, path: str, body: Mapping[str, object]
) -> Mapping[str, object]:
    """Read the record Honcho's read-only `POST <path>` returns for `body` (as a representation)."""
    return _record(_send(workspace, "POST", path, {}, body))


def find(workspace: Workspace, path: str) -> Mapping[str, object] | None:
    """Read the record Honcho's `GET <path>` returns, or None when Honcho has no such record."""
    try:
        return get(workspace, path)
    except Missing:
        return None


def post_records(
    workspace: Workspace, path: str, body: Mapping[str, object]
) -> list[Mapping[str, object]]:
    """Read the records Honcho's `POST <path>` answers as a bare list (as a peer's `/search`)."""
    data = _send(workspace, "POST", path, {}, body)
    if not isinstance(data, list):
        raise HTTPException(502, MALFORMED)
    return [_record(item) for item in cast("list[object]", data)]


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
    page = _record(
        _send(workspace, listing.method, listing.path, query, listing.body or {})
    )
    items, next_page = page.get("items"), page.get("next_page")
    if not isinstance(items, list):
        raise HTTPException(502, MALFORMED)
    rows = [
        cast("dict[str, object]", item)
        for item in cast("list[object]", items)
        if isinstance(item, dict)
    ]
    if len(rows) != len(cast("list[object]", items)):
        raise HTTPException(502, MALFORMED)
    return Page(
        items=list(rows),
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


def created_between(
    start: datetime | None, before: datetime | None
) -> dict[str, object]:
    """Honcho's list filter for rows created from `start` up to `before`, either left open."""
    created: dict[str, str] = {}
    if start is not None:
        created["gte"] = start.isoformat()
    if before is not None:
        created["lt"] = before.isoformat()
    return {"created_at": created} if created else {}


def segment(name: str) -> str:
    """A Honcho ID as one path segment."""
    return urllib.parse.quote(name, safe="")
