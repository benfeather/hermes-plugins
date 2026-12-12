"""The routes of the Memory pages that read a peer's memory: its conclusions, dream runs, message
search and profile."""

from typing import Annotated

from fastapi import APIRouter, Query
from fastapi.responses import JSONResponse

from .conclusion import detail as conclusion_detail
from .conclusions import ConclusionsQuery, conclusions
from .dream import detail as dream_detail
from .dreams import DreamsQuery, dreams
from .message_search import MessageSearchQuery, search_messages
from .profile import profile
from .route_common import answer, workspace_for

router = APIRouter()


@router.get("/conclusions")
def list_conclusions(query: Annotated[ConclusionsQuery, Query()]) -> JSONResponse:
    """One page of the peer's conclusions, newest first, narrowed by the sidebar's filters."""
    page = conclusions(workspace_for(query.workspace), query)
    return answer({"conclusions": page.conclusions, "nextCursor": page.next_cursor})


@router.get("/conclusion")
def show_conclusion(workspace: str, id: str) -> JSONResponse:
    """A conclusion with its premises and the messages it and its premises cite."""
    return answer(conclusion_detail(workspace_for(workspace), id))


@router.get("/dreams")
def list_dreams(query: Annotated[DreamsQuery, Query()]) -> JSONResponse:
    """One page of the peer's dream runs, newest first, narrowed by the sidebar's filters."""
    page = dreams(workspace_for(query.workspace), query)
    return answer({"dreams": page.dreams, "nextCursor": page.next_cursor})


@router.get("/dream")
def show_dream(workspace: str, id: str) -> JSONResponse:
    """A dream run with the conclusions it created, their premises, and those it removed."""
    return answer(dream_detail(workspace_for(workspace), id))


@router.get("/search")
def find_messages(query: Annotated[MessageSearchQuery, Query()]) -> JSONResponse:
    """The peer's messages that best match a submitted query, within the Search page's filters."""
    return answer({"messages": search_messages(workspace_for(query.workspace), query)})


@router.get("/profile")
def show_profile(workspace: str, peer: str) -> JSONResponse:
    """The peer's own card and its representation."""
    return answer(profile(workspace_for(workspace), peer))
