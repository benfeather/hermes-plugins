"""The routes test cases' shared fixture: a fake Honcho, two Hermes profiles on its workspace, and
helpers to call the routes as Hermes would."""

import json
import os
import re
import socket
import tempfile
import unittest
from collections.abc import Callable, Generator
from contextlib import contextmanager
from pathlib import Path
from typing import ClassVar, cast, override
from unittest import mock

from fake_honcho import FakeHoncho, Request
from fastapi import HTTPException
from fastapi.responses import JSONResponse
from honcho_browser import routes, titles
from honcho_browser.routes import SessionsQuery

# Honcho's peer message search, the one call that costs (an embedding per query)
PAID_SEARCH = re.compile(r"/v3/workspaces/[^/]+/peers/[^/]+/search")
# Every Honcho call the backend may make (the spec's allowlist, as far as the routes so far need it)
ALLOWLIST = [
    ("POST", re.compile(r"/v3/workspaces/[^/]+/peers/list")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/peers/[^/]+/sessions")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/scopes/[^/]+/sessions/list")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/sessions/list")),
    ("GET", re.compile(r"/v3/workspaces/[^/]+/sessions/[^/]+/summaries")),
    ("GET", re.compile(r"/v3/workspaces/[^/]+/sessions/[^/]+/peers")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/sessions/[^/]+/messages/list")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/conclusions/list")),
    ("GET", re.compile(r"/v3/workspaces/[^/]+/conclusions/[^/]+")),
    ("GET", re.compile(r"/v3/workspaces/[^/]+/sessions/[^/]+/messages/[^/]+")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/dreams/list")),
    ("GET", re.compile(r"/v3/workspaces/[^/]+/dreams/[^/]+")),
    ("POST", PAID_SEARCH),
    ("GET", re.compile(r"/v3/workspaces/[^/]+/peers/[^/]+/card")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/peers/[^/]+/representation")),
]
PEERS = "/v3/workspaces/shared/peers/list"
SAM_SESSIONS = "/v3/workspaces/shared/peers/sam/sessions"
LAPTOP_SESSIONS = "/v3/workspaces/shared/scopes/sam-laptop/sessions/list"
SESSION_LIST = "/v3/workspaces/shared/sessions/list"
LISBON = "/v3/workspaces/shared/sessions/lisbon"
# The calls one session's detail sends, each answered in setUp
DETAIL_CALLS = [
    ("POST", SESSION_LIST),
    ("GET", f"{LISBON}/summaries"),
    ("GET", f"{LISBON}/peers"),
    ("POST", f"{LISBON}/messages/list"),
]


def paged(
    pages: dict[str, dict[str, object]],
) -> Callable[[Request], tuple[int, object]]:
    """Honcho's cursor pages: the page for each request's cursor, the first page for an empty one."""
    return lambda request: (200, pages[request.query.get("cursor", "")])


def body(response: JSONResponse) -> dict[str, object]:
    return cast("dict[str, object]", json.loads(bytes(response.body)))


def closed_port() -> int:
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return cast("tuple[str, int]", probe.getsockname())[1]


class RoutesCase(unittest.TestCase):
    """The routes over a fake Honcho, with two profiles sharing the workspace `shared`."""

    honcho: ClassVar[FakeHoncho]
    home: Path = Path()
    # Each profile home's Hermes chats, by Hermes session ID: the titles Hermes' state reader gives
    chats: dict[Path, dict[str, str]]

    def __init__(self, methodName: str = "runTest") -> None:
        super().__init__(methodName)
        self.chats = {}

    @override
    @classmethod
    def setUpClass(cls) -> None:
        cls.honcho = FakeHoncho()

    @override
    @classmethod
    def tearDownClass(cls) -> None:
        cls.honcho.close()

    @override
    def setUp(self) -> None:
        self.honcho.reset()
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.home = Path(directory.name)
        self.chats = {}
        reader = mock.patch.object(titles, "profile_titles", self.profile_chats)
        _ = reader.start()
        self.addCleanup(reader.stop)
        self.profile(None, "hermes", {"peerName": "sam"})
        self.profile("coder", "hermes_coder", {"apiKey": "secret-key"})
        self.honcho.answers[("POST", PEERS)] = paged(
            {
                "": {
                    "items": [{"id": "sam"}, {"id": "hermes"}],
                    "next_page": "cursor-2",
                },
                "cursor-2": {"items": [], "next_page": None},
            }
        )
        self.honcho.answers[("POST", SAM_SESSIONS)] = (
            200,
            {
                "items": [
                    {
                        "id": "20261003_191204_8c2f1a",
                        "created_at": "2026-10-03T19:12:00Z",
                        "metadata": {"secret": "unshown"},
                        "is_active": True,
                        "workspace_id": "shared",
                        "configuration": {},
                    }
                ],
                "next_page": "sessions-2",
            },
        )
        self.answer_lisbon()

    def answer_lisbon(self) -> None:
        """Honcho's answers for the session `lisbon`: two members, a short summary, two messages."""
        self.honcho.answers[("POST", SESSION_LIST)] = (
            200,
            {
                "items": [
                    {
                        "id": "lisbon",
                        "created_at": "2026-10-03T19:12:00Z",
                        "metadata": {"secret": "unshown"},
                    }
                ],
                "next_page": None,
            },
        )
        self.honcho.answers[("GET", f"{LISBON}/summaries")] = (
            200,
            {
                "id": "lisbon",
                "short_summary": {
                    "content": "Sam plans\na trip.",
                    "message_id": "m2",
                    "summary_type": "short",
                    "created_at": "2026-10-03T20:00:00Z",
                    "token_count": 5,
                },
                "long_summary": None,
            },
        )
        self.honcho.answers[("GET", f"{LISBON}/peers")] = paged(
            {
                "": {"items": [{"id": "sam"}], "next_page": "more"},
                "more": {"items": [{"id": "hermes"}], "next_page": None},
            }
        )
        self.honcho.answers[("POST", f"{LISBON}/messages/list")] = (
            200,
            {
                "items": [
                    {
                        "id": "m1",
                        "peer_id": "sam",
                        "content": "Where should\nI stay?",
                        "created_at": "2026-10-03T19:12:00Z",
                        "token_count": 4,
                        "metadata": {},
                    },
                    {
                        "id": "m2",
                        "peer_id": "hermes",
                        "content": "Alfama.",
                        "created_at": "2026-10-03T19:14:00Z",
                        "token_count": 2,
                        "metadata": {},
                    },
                ],
                "next_page": "messages-2",
            },
        )

    def profile_chats(self, home: Path) -> dict[str, str]:
        """Hermes' state reader, faked: the titled chats of the profile at `home`."""
        return self.chats.get(home, {})

    def profile(self, name: str | None, host: str, block: dict[str, str]) -> None:
        home = self.home if name is None else self.home / "profiles" / name
        home.mkdir(parents=True, exist_ok=True)
        config = {"baseUrl": f"{self.honcho.url}/v3", "workspace": "shared"} | block
        _ = (home / "honcho.json").write_text(json.dumps({"hosts": {host: config}}))

    @contextmanager
    def environment(self) -> Generator[None]:
        with mock.patch.dict(os.environ, {"HERMES_HOME": str(self.home)}, clear=True):
            yield

    def workspace_key(self) -> str:
        with self.environment():
            [workspace] = cast(
                "list[dict[str, str]]", body(routes.list_workspaces())["workspaces"]
            )
        return workspace["key"]

    def refused(self, call: Callable[[], object]) -> HTTPException:
        with self.environment(), self.assertRaises(HTTPException) as raised:
            _ = call()
        return raised.exception

    def sessions(self, query: SessionsQuery) -> dict[str, object]:
        """Lists sam's sessions in the configured workspace, with `query`'s filters."""
        key = self.workspace_key()
        with self.environment():
            return body(
                routes.list_sessions(query.model_copy(update={"workspace": key}))
            )
