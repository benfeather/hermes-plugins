"""The page's own read-only API: each route takes an opaque workspace key, never a Honcho URL or key,
and returns only the fields the page shows."""

import os

from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse

from .config import Workspace, workspaces
from .honcho import list_page

router = APIRouter()
NOT_CONFIGURED = (
    "Honcho is not configured: no Hermes profile has a honcho.json host block."
)


def _json(content: object) -> JSONResponse:
    return JSONResponse(content, headers={"Cache-Control": "no-store"})


def _configured() -> list[Workspace]:
    found = workspaces(os.environ)
    if not found:
        raise HTTPException(503, NOT_CONFIGURED)
    return found


def _workspace(key: str) -> Workspace:
    found = next((w for w in _configured() if w.key == key), None)
    if found is None:
        raise HTTPException(404, "No Hermes profile uses this Honcho workspace.")
    return found


@router.get("/workspaces")
def list_workspaces() -> JSONResponse:
    return _json(
        {
            "workspaces": [
                {"key": w.key, "label": w.label, "defaultPeer": w.default_peer}
                for w in _configured()
            ]
        }
    )


@router.get("/peers")
def list_peers(workspace: str, cursor: str | None = None) -> JSONResponse:
    scope = _workspace(workspace)
    page = list_page(scope, "/peers", cursor)
    ids = [item.get("id") for item in page.items]
    return _json(
        {
            "peers": [
                {"id": peer, "default": peer == scope.default_peer}
                for peer in ids
                if isinstance(peer, str)
            ],
            "nextCursor": page.next_cursor,
        }
    )
