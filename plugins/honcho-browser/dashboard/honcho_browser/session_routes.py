"""The routes of the Sessions page: the sidebar's list, its rows' summaries, and one session."""

from typing import Annotated

from fastapi import APIRouter, Query
from fastapi.responses import JSONResponse

from .listing import PAGE_SIZE
from .route_common import answer, workspace_for
from .session import detail, messages_page, summaries_of
from .sessions import SessionsQuery, sessions

router = APIRouter()


@router.get("/sessions")
def list_sessions(query: Annotated[SessionsQuery, Query()]) -> JSONResponse:
    """One page of the peer's sessions, newest first, narrowed by the sidebar's filters."""
    return answer(sessions(workspace_for(query.workspace), query))


@router.get("/summaries")
def list_summaries(
    workspace: str, id: Annotated[list[str], Query(max_length=PAGE_SIZE)]
) -> JSONResponse:
    """The short summaries of a page of sessions, as their rows show them, read concurrently."""
    found = summaries_of(workspace_for(workspace), id, len(id))
    return answer(
        {
            "summaries": [
                {"id": session, "short": written["short"]}
                for session, written in zip(id, found, strict=True)
            ]
        }
    )


@router.get("/session")
def show_session(workspace: str, id: str, cursor: str | None = None) -> JSONResponse:
    """A session's detail with its first page of messages, or with `cursor`, that page alone."""
    scope = workspace_for(workspace)
    if cursor:
        return answer(messages_page(scope, id, cursor))
    return answer(detail(scope, id))
