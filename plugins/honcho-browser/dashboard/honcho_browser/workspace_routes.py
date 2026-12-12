"""The routes that list what the page's scope bar picks from: workspaces, peers and scopes."""

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from .listing import Listing, list_all, list_page
from .route_common import answer, configured, workspace_for

# Honcho names the peer behind each scope with this prefix
SCOPE_PEER_PREFIX = "scope."

router = APIRouter()


@router.get("/workspaces")
def list_workspaces() -> JSONResponse:
    """Every configured workspace, by its opaque key, its profiles' names and its default peer."""
    return answer(
        {
            "workspaces": [
                {"key": w.key, "label": w.label, "defaultPeer": w.default_peer}
                for w in configured()
            ]
        }
    )


@router.get("/peers")
def list_peers(workspace: str, cursor: str | None = None) -> JSONResponse:
    """One page of the workspace's peers, flagging the one its profiles name as theirs."""
    scope = workspace_for(workspace)
    page = list_page(scope, Listing("/peers/list"), cursor)
    ids = [item.get("id") for item in page.items]
    return answer(
        {
            "peers": [
                {"id": peer, "default": peer == scope.default_peer}
                for peer in ids
                if isinstance(peer, str)
            ],
            "nextCursor": page.next_cursor,
        }
    )


@router.get("/scopes")
def list_scopes(workspace: str) -> JSONResponse:
    """The scopes (the repositories and machines Hermes joins sessions to) the workspace has."""
    peers = list_all(
        workspace_for(workspace), Listing("/peers/list", {"kind": "scope"})
    )
    ids = [peer.get("id") for peer in peers]
    return answer(
        {
            "scopes": [
                name.removeprefix(SCOPE_PEER_PREFIX)
                for name in ids
                if isinstance(name, str) and name.startswith(SCOPE_PEER_PREFIX)
            ]
        }
    )
