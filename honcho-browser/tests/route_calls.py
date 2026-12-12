"""A call of every route with every filter it takes, and the fake Honcho's answers for them."""

from collections.abc import Callable
from datetime import UTC, datetime

from fake_honcho import FakeHoncho
from honcho_browser import memory_routes, session_routes, workspace_routes
from honcho_browser.conclusions import ConclusionsQuery
from honcho_browser.dreams import DreamsQuery
from honcho_browser.message_search import MessageSearchQuery
from honcho_browser.sessions import SessionsQuery

SHARED = "/v3/workspaces/shared"
START = datetime(2026, 1, 1, tzinfo=UTC)
BEFORE = datetime(2027, 1, 1, tzinfo=UTC)


def answer_every_route(honcho: FakeHoncho) -> None:
    """Answer the calls of the memory routes, beyond the shared workspace's own answers."""
    honcho.answers[("POST", f"{SHARED}/conclusions/list")] = (
        200,
        {"items": [], "next_page": None},
    )
    honcho.answers[("POST", f"{SHARED}/dreams/list")] = (
        200,
        {
            "items": [
                {"id": "d1", "dream_type": "omni", "started_at": "2026-12-01T03:20:00Z"}
            ]
        },
    )
    honcho.answers[("GET", f"{SHARED}/dreams/d1")] = (
        200,
        {"id": "d1", "created": [], "removed": []},
    )
    honcho.answers[("POST", f"{SHARED}/peers/sam/search")] = (200, [])
    made = {"created_at": "2026-12-05T01:50:40Z", "observer_id": "hermes"}
    honcho.answers[("GET", f"{SHARED}/conclusions/derived")] = (
        200,
        made | {"id": "derived", "level": "deductive", "source_ids": ["cited"]},
    )
    honcho.answers[("GET", f"{SHARED}/conclusions/cited")] = (
        200,
        made | {"id": "cited", "session_id": "lisbon", "source_message_ids": ["m1"]},
    )
    honcho.answers[("POST", f"{SHARED}/peers/sam/representation")] = (
        200,
        {"representation": ""},
    )


def every_route_call(key: str) -> dict[str, Callable[[], object]]:
    """Each route's path, and a call of it in the workspace `key` with every filter it takes."""
    sessions = SessionsQuery(
        workspace=key, peer="sam", scope="sam-laptop", start=START, before=BEFORE, q="s"
    )
    conclusions = ConclusionsQuery(
        workspace=key,
        peer="sam",
        direction="made",
        level="explicit",
        session="lisbon",
        start=START,
        before=BEFORE,
    )
    dreams = DreamsQuery(
        workspace=key, peer="sam", direction="made", start=START, before=BEFORE
    )
    search = MessageSearchQuery(
        workspace=key,
        peer="sam",
        q="s",
        scope="sam-laptop",
        limit=10,
        start=START,
        before=BEFORE,
    )
    return {
        "/workspaces": workspace_routes.list_workspaces,
        "/peers": lambda: workspace_routes.list_peers(key, cursor="cursor-2"),
        "/scopes": lambda: workspace_routes.list_scopes(key),
        "/sessions": lambda: (
            session_routes.list_sessions(sessions),
            session_routes.list_sessions(sessions.model_copy(update={"q": None})),
        ),
        "/summaries": lambda: session_routes.list_summaries(key, ["lisbon"]),
        "/session": lambda: (
            session_routes.show_session(key, "lisbon"),
            session_routes.show_session(key, "lisbon", cursor="messages-2"),
        ),
        "/conclusions": lambda: (
            memory_routes.list_conclusions(conclusions),
            memory_routes.list_conclusions(conclusions.model_copy(update={"q": "s"})),
        ),
        "/conclusion": lambda: memory_routes.show_conclusion(key, "derived"),
        "/dreams": lambda: (
            memory_routes.list_dreams(dreams),
            memory_routes.list_dreams(
                dreams.model_copy(update={"q": "s", "type": "omni"})
            ),
        ),
        "/dream": lambda: memory_routes.show_dream(key, "d1"),
        "/search": lambda: memory_routes.find_messages(search),
        "/profile": lambda: memory_routes.show_profile(key, "sam"),
    }
