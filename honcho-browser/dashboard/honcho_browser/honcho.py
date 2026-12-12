"""Read-only calls to Honcho's `/v3` REST API, through the standard library alone.

Honcho's SDK sends a get-or-create `POST` from `Honcho(...)`, `peer()` and `session()`, so the
backend speaks HTTP itself, and only through the calls this module offers.
"""

import json
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Mapping
from http.client import HTTPResponse
from typing import Literal, cast

from fastapi import HTTPException

from .config import Workspace
from .json_shapes import as_list, as_object

TIMEOUT_SECONDS = 10
EXPIRED = "Honcho credentials expired; use Hermes to refresh."
UNREACHABLE = "Honcho is unreachable."
MALFORMED = "Honcho sent a response the page cannot read."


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


def send(
    workspace: Workspace,
    method: Literal["GET", "POST"],
    path: str,
    query: Mapping[str, str],
    body: object = None,
) -> object:
    """Send one call to Honcho and return its parsed JSON, or raise the page's error for it."""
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


def record(data: object) -> Mapping[str, object]:
    """`data` as the record Honcho sent, or the page's error when it is not one."""
    found = as_object(data)
    if found is None:
        raise HTTPException(502, MALFORMED)
    return found


def records(data: object) -> list[Mapping[str, object]]:
    """`data` as the records Honcho sent, or the page's error when it is not a list of them."""
    items = as_list(data)
    if items is None:
        raise HTTPException(502, MALFORMED)
    return [record(item) for item in items]


def get(workspace: Workspace, path: str) -> Mapping[str, object]:
    """Read the record Honcho's `GET <path>` returns (as a session's `/summaries`)."""
    return record(send(workspace, "GET", path, {}))


def post(
    workspace: Workspace, path: str, body: Mapping[str, object]
) -> Mapping[str, object]:
    """Read the record Honcho's read-only `POST <path>` returns for `body` (as a representation)."""
    return record(send(workspace, "POST", path, {}, body))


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
    return records(send(workspace, "POST", path, {}, body))


def segment(name: str) -> str:
    """A Honcho ID as one path segment."""
    return urllib.parse.quote(name, safe="")
