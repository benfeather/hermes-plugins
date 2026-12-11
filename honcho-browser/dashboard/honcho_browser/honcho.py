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
from http.client import HTTPResponse
from typing import cast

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


def _failure(error: OSError) -> HTTPException:
    """Honcho's failures, as the page reports them: never Honcho's own 401, which the Webapp would
    take as its own sign-in expiring."""
    if isinstance(error, urllib.error.HTTPError):
        if error.code == 401:
            return HTTPException(502, EXPIRED)
        return HTTPException(502, f"Honcho answered {error.code}.")
    return HTTPException(502, UNREACHABLE)


def _post(
    workspace: Workspace, path: str, query: Mapping[str, str], body: object
) -> object:
    workspace_id = urllib.parse.quote(workspace.name, safe="")
    url = f"{workspace.base_url}/v3/workspaces/{workspace_id}{path}?{urllib.parse.urlencode(query)}"
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if workspace.api_key:
        headers["Authorization"] = f"Bearer {workspace.api_key}"
    request = urllib.request.Request(
        url, json.dumps(body).encode(), headers, method="POST"
    )
    try:
        with cast(
            "HTTPResponse", urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS)
        ) as response:
            return cast("object", json.load(response))
    except OSError as error:
        raise _failure(error) from None
    except ValueError:
        raise HTTPException(502, MALFORMED) from None


def list_page(
    workspace: Workspace,
    path: str,
    cursor: str | None,
    body: Mapping[str, object] | None = None,
) -> Page:
    """Read one page of the list at `path` (as `/peers`).

    Calls Honcho's `POST <path>/list` in cursor mode: `cursor` None reads the first page.
    """
    query = {"size": str(PAGE_SIZE), "cursor": cursor or ""}
    data = _post(workspace, f"{path}/list", query, body or {})
    if not isinstance(data, dict):
        raise HTTPException(502, MALFORMED)
    page = cast("dict[str, object]", data)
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
