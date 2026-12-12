"""What every route of the page's API shares: its answers, and the workspace a key names."""

import os

from fastapi import HTTPException
from fastapi.responses import JSONResponse

from .config import Workspace, workspaces

NOT_CONFIGURED = (
    "Honcho is not configured: no Hermes profile has a honcho.json host block."
)


def answer(content: object) -> JSONResponse:
    """`content` as a route's JSON answer, which the browser never caches."""
    return JSONResponse(content, headers={"Cache-Control": "no-store"})


def configured() -> list[Workspace]:
    """Every workspace the Hermes profiles configure, or the page's error when none does."""
    found = workspaces(os.environ)
    if not found:
        raise HTTPException(503, NOT_CONFIGURED)
    return found


def workspace_for(key: str) -> Workspace:
    """The configured workspace with the opaque `key`, or the page's 404 when none has it."""
    found = next((w for w in configured() if w.key == key), None)
    if found is None:
        raise HTTPException(404, "No Hermes profile uses this Honcho workspace.")
    return found
