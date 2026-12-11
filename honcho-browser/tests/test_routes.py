import json
import os
import re
import socket
import tempfile
import threading
import unittest
from collections.abc import Callable, Generator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import ClassVar, cast, override
from unittest import mock

from fake_honcho import Answer, FakeHoncho, Reply, Request
from fastapi import HTTPException
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from honcho_browser import routes
from honcho_browser.routes import SessionsQuery

# Every Honcho call the backend may make (the spec's allowlist, as far as the routes so far need it)
ALLOWLIST = [
    ("POST", re.compile(r"/v3/workspaces/[^/]+/peers/list")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/peers/[^/]+/sessions")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/scopes/[^/]+/sessions/list")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/sessions/list")),
    ("GET", re.compile(r"/v3/workspaces/[^/]+/sessions/[^/]+/summaries")),
    ("GET", re.compile(r"/v3/workspaces/[^/]+/sessions/[^/]+/peers")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/sessions/[^/]+/messages/list")),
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


class RoutesTest(unittest.TestCase):
    honcho: ClassVar[FakeHoncho]
    home: Path = Path()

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

    def test_lists_each_workspace_once_named_by_its_profiles_without_server_or_key(
        self,
    ) -> None:
        with self.environment():
            response = routes.list_workspaces()
        self.assertEqual(
            body(response)["workspaces"],
            [
                {
                    "key": self.workspace_key(),
                    "label": "default, coder",
                    "defaultPeer": "sam",
                }
            ],
        )
        self.assertNotIn(b"secret-key", bytes(response.body))
        self.assertNotIn(
            str(self.honcho.server.server_address[1]).encode(), bytes(response.body)
        )

    def test_says_when_no_profile_configures_honcho(self) -> None:
        for home in (
            self.home / "honcho.json",
            self.home / "profiles" / "coder" / "honcho.json",
        ):
            home.unlink()
        refusal = self.refused(routes.list_workspaces)
        self.assertEqual(refusal.status_code, 503)
        self.assertIn("not configured", str(refusal.detail))

    def test_lists_the_workspaces_peers_flagging_the_default(self) -> None:
        key = self.workspace_key()
        with self.environment():
            peers = body(routes.list_peers(key))
        self.assertEqual(
            peers,
            {
                "peers": [
                    {"id": "sam", "default": True},
                    {"id": "hermes", "default": False},
                ],
                "nextCursor": "cursor-2",
            },
        )
        [request] = self.honcho.requests
        self.assertEqual(request.query, {"size": "50", "cursor": "", "reverse": "true"})
        self.assertEqual(request.authorization, "Bearer secret-key")

    def test_pages_on_with_the_cursor_to_the_end(self) -> None:
        self.honcho.answers[("POST", PEERS)] = (200, {"items": [], "next_page": None})
        key = self.workspace_key()
        with self.environment():
            peers = body(routes.list_peers(key, cursor="cursor-2"))
        self.assertIsNone(peers["nextCursor"])
        self.assertEqual(self.honcho.requests[0].query["cursor"], "cursor-2")

    def test_sends_no_credentials_when_no_profile_has_a_key(self) -> None:
        (self.home / "profiles" / "coder" / "honcho.json").unlink()
        with self.environment():
            _ = routes.list_peers(self.workspace_key())
        self.assertIsNone(self.honcho.requests[0].authorization)

    def test_refuses_an_unknown_workspace(self) -> None:
        self.assertEqual(
            self.refused(lambda: routes.list_peers("unknown")).status_code, 404
        )
        self.assertEqual(self.honcho.requests, [])

    def test_reports_expired_credentials(self) -> None:
        self.honcho.answers[("POST", PEERS)] = (401, {"detail": "Unauthorized"})
        key = self.workspace_key()
        refusal = self.refused(lambda: routes.list_peers(key))
        self.assertEqual(
            refusal.detail, "Honcho credentials expired; use Hermes to refresh."
        )

    def test_reports_any_other_honcho_error(self) -> None:
        self.honcho.answers[("POST", PEERS)] = (500, {"detail": "Boom"})
        key = self.workspace_key()
        self.assertEqual(self.refused(lambda: routes.list_peers(key)).status_code, 502)

    def test_reports_a_malformed_honcho_answer(self) -> None:
        self.honcho.answers[("POST", PEERS)] = (200, {"items": "none"})
        key = self.workspace_key()
        self.assertEqual(self.refused(lambda: routes.list_peers(key)).status_code, 502)

    def test_reports_an_unreachable_honcho(self) -> None:
        self.profile(None, "hermes", {"baseUrl": f"http://127.0.0.1:{closed_port()}"})
        (self.home / "profiles" / "coder" / "honcho.json").unlink()
        key = self.workspace_key()
        refusal = self.refused(lambda: routes.list_peers(key))
        self.assertEqual(refusal.status_code, 502)
        self.assertIn("unreachable", str(refusal.detail))

    def sessions(self, query: SessionsQuery) -> dict[str, object]:
        """Lists sam's sessions in the configured workspace, with `query`'s filters."""
        key = self.workspace_key()
        with self.environment():
            return body(
                routes.list_sessions(query.model_copy(update={"workspace": key}))
            )

    def test_lists_a_peers_sessions_newest_first_with_only_their_id_and_start(
        self,
    ) -> None:
        self.assertEqual(
            self.sessions(SessionsQuery(workspace="", peer="sam")),
            {
                "sessions": [
                    {
                        "id": "20261003_191204_8c2f1a",
                        "createdAt": "2026-10-03T19:12:00Z",
                    }
                ],
                "nextCursor": "sessions-2",
            },
        )
        [request] = self.honcho.requests
        self.assertEqual(request.path, SAM_SESSIONS)
        self.assertEqual(request.query, {"size": "50", "cursor": "", "reverse": "true"})
        self.assertEqual(request.body, {})

    def test_pages_on_through_a_peers_sessions(self) -> None:
        _ = self.sessions(SessionsQuery(workspace="", peer="sam", cursor="sessions-2"))
        self.assertEqual(self.honcho.requests[0].query["cursor"], "sessions-2")

    def test_filters_sessions_by_start_time_range_and_id_through_honcho(self) -> None:
        _ = self.sessions(
            SessionsQuery(
                workspace="",
                peer="sam",
                start=datetime(2026, 9, 30, 23, tzinfo=UTC),
                before=datetime(2026, 10, 31, 23, tzinfo=UTC),
                q="8c2f",
            )
        )
        self.assertEqual(
            self.honcho.requests[0].body,
            {
                "filters": {
                    "created_at": {
                        "gte": "2026-09-30T23:00:00+00:00",
                        "lt": "2026-10-31T23:00:00+00:00",
                    },
                    "id": {"icontains": "8c2f"},
                }
            },
        )

    def test_filters_sessions_by_scope_through_the_scopes_members(self) -> None:
        self.honcho.answers[("POST", LAPTOP_SESSIONS)] = paged(
            {
                "": {"items": [{"id": "s1"}, {"id": "s2"}], "next_page": "more"},
                "more": {"items": [{"id": "s3"}], "next_page": None},
            }
        )
        _ = self.sessions(
            SessionsQuery(workspace="", peer="sam", scope="sam-laptop", q="s")
        )
        *scope_pages, listing = self.honcho.requests
        self.assertEqual([r.path for r in scope_pages], [LAPTOP_SESSIONS] * 2)
        self.assertEqual(
            listing.body,
            {"filters": {"id": {"in": ["s1", "s2", "s3"], "icontains": "s"}}},
        )

    def test_lists_the_workspaces_scopes_by_name_from_its_scope_peers(self) -> None:
        self.honcho.answers[("POST", PEERS)] = paged(
            {
                "": {"items": [{"id": "scope.sam-laptop"}], "next_page": "more"},
                "more": {"items": [{"id": "scope.hermes-plugins"}], "next_page": None},
            }
        )
        key = self.workspace_key()
        with self.environment():
            scopes = body(routes.list_scopes(key))
        self.assertEqual(scopes, {"scopes": ["sam-laptop", "hermes-plugins"]})
        self.assertEqual(
            [r.body for r in self.honcho.requests], [{"kind": "scope"}] * 2
        )

    def session(self, cursor: str | None = None) -> dict[str, object]:
        """The detail of the session `lisbon` in the configured workspace."""
        key = self.workspace_key()
        with self.environment():
            return body(routes.show_session(key, "lisbon", cursor))

    def test_shows_a_sessions_summaries_members_and_first_messages_oldest_first(
        self,
    ) -> None:
        self.assertEqual(
            self.session(),
            {
                "session": {"id": "lisbon", "createdAt": "2026-10-03T19:12:00Z"},
                "summaries": {"short": "Sam plans\na trip.", "long": None},
                "members": ["sam", "hermes"],
                "messages": [
                    {
                        "id": "m1",
                        "peer": "sam",
                        "content": "Where should\nI stay?",
                        "createdAt": "2026-10-03T19:12:00Z",
                    },
                    {
                        "id": "m2",
                        "peer": "hermes",
                        "content": "Alfama.",
                        "createdAt": "2026-10-03T19:14:00Z",
                    },
                ],
                "nextCursor": "messages-2",
            },
        )
        requests = {r.path: r for r in self.honcho.requests}
        self.assertEqual(requests[SESSION_LIST].body, {"filters": {"id": "lisbon"}})
        messages = requests[f"{LISBON}/messages/list"]
        self.assertEqual(messages.query["reverse"], "false")
        self.assertEqual(messages.query["size"], "50")

    def test_sends_a_sessions_honcho_calls_concurrently(self) -> None:
        # Each call answers only once all of them have arrived, which sequential calls never do
        arrived = threading.Barrier(len(DETAIL_CALLS), timeout=2)
        self.honcho.answers[("GET", f"{LISBON}/peers")] = (
            200,
            {"items": [{"id": "sam"}], "next_page": None},
        )
        for call in DETAIL_CALLS:
            answer = self.honcho.answers[call]

            def together(request: Request, answer: Answer = answer) -> Reply:
                _ = arrived.wait()
                return answer if isinstance(answer, tuple) else answer(request)

            self.honcho.answers[call] = together
        self.assertEqual(self.session()["members"], ["sam"])

    def test_pages_on_through_a_sessions_messages_alone(self) -> None:
        self.assertEqual(
            set(self.session(cursor="messages-2")), {"messages", "nextCursor"}
        )
        [request] = self.honcho.requests
        self.assertEqual(request.path, f"{LISBON}/messages/list")
        self.assertEqual(request.query["cursor"], "messages-2")

    def test_shows_a_session_with_no_summary_yet(self) -> None:
        self.honcho.answers[("GET", f"{LISBON}/summaries")] = (
            200,
            {"id": "lisbon", "short_summary": None, "long_summary": None},
        )
        self.assertEqual(self.session()["summaries"], {"short": None, "long": None})

    def test_refuses_a_session_honcho_does_not_have(self) -> None:
        self.honcho.answers[("POST", SESSION_LIST)] = (
            200,
            {"items": [], "next_page": None},
        )
        key = self.workspace_key()
        refusal = self.refused(lambda: routes.show_session(key, "lisbon"))
        self.assertEqual(refusal.status_code, 404)

    def test_no_route_calls_honcho_outside_the_allowlist(self) -> None:
        key = self.workspace_key()
        self.honcho.answers[("POST", LAPTOP_SESSIONS)] = (
            200,
            {"items": [{"id": "s1"}], "next_page": None},
        )
        everything = SessionsQuery(
            workspace="",
            peer="sam",
            scope="sam-laptop",
            start=datetime(2026, 1, 1, tzinfo=UTC),
            before=datetime(2027, 1, 1, tzinfo=UTC),
            q="s",
        )
        calls: dict[str, Callable[[], object]] = {
            "/workspaces": routes.list_workspaces,
            "/peers": lambda: routes.list_peers(key, cursor="cursor-2"),
            "/scopes": lambda: routes.list_scopes(key),
            "/sessions": lambda: routes.list_sessions(
                everything.model_copy(update={"workspace": key})
            ),
            "/session": lambda: (
                routes.show_session(key, "lisbon"),
                routes.show_session(key, "lisbon", cursor="messages-2"),
            ),
        }
        paths = {r.path for r in routes.router.routes if isinstance(r, APIRoute)}
        self.assertEqual(paths, set(calls), "every route is called below")
        with self.environment():
            for call in calls.values():
                _ = call()
        self.assertTrue(self.honcho.requests)
        for request in self.honcho.requests:
            allowed = any(
                m == request.method and p.fullmatch(request.path) for m, p in ALLOWLIST
            )
            self.assertTrue(
                allowed, f"{request.method} {request.path} is not allowlisted"
            )


if __name__ == "__main__":
    _ = unittest.main()
