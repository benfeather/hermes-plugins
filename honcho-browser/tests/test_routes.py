import threading
import unittest
from collections.abc import Callable
from datetime import UTC, datetime

from fake_honcho import Answer, Reply, Request
from fastapi.routing import APIRoute
from honcho_browser import routes
from honcho_browser.conclusions import ConclusionsQuery
from honcho_browser.dreams import DreamsQuery
from honcho_browser.message_search import MessageSearchQuery
from honcho_browser.routes import SessionsQuery
from routes_case import (
    ALLOWLIST,
    DETAIL_CALLS,
    LAPTOP_SESSIONS,
    LISBON,
    PAID_SEARCH,
    PEERS,
    SAM_SESSIONS,
    SESSION_LIST,
    RoutesCase,
    body,
    closed_port,
    paged,
)


class RoutesTest(RoutesCase):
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
                        "title": None,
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

    def test_filters_sessions_by_start_time_range_through_honcho(self) -> None:
        _ = self.sessions(
            SessionsQuery(
                workspace="",
                peer="sam",
                start=datetime(2026, 9, 30, 23, tzinfo=UTC),
                before=datetime(2026, 10, 31, 23, tzinfo=UTC),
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
        _ = self.sessions(SessionsQuery(workspace="", peer="sam", scope="sam-laptop"))
        *scope_pages, listing = self.honcho.requests
        self.assertEqual([r.path for r in scope_pages], [LAPTOP_SESSIONS] * 2)
        self.assertEqual(
            listing.body,
            {"filters": {"id": {"in": ["s1", "s2", "s3"]}}},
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
            {"items": [{"id": "lisbon"}], "next_page": None},
        )
        self.honcho.answers[("POST", SAM_SESSIONS)] = (
            200,
            {"items": [{"id": "lisbon", "created_at": "2026-10-03T19:12:00Z"}]},
        )
        everything = SessionsQuery(
            workspace="",
            peer="sam",
            scope="sam-laptop",
            start=datetime(2026, 1, 1, tzinfo=UTC),
            before=datetime(2027, 1, 1, tzinfo=UTC),
            q="s",
        )
        conclusions = ConclusionsQuery(
            workspace=key,
            peer="sam",
            direction="made",
            level="explicit",
            session="lisbon",
            start=datetime(2026, 1, 1, tzinfo=UTC),
            before=datetime(2027, 1, 1, tzinfo=UTC),
        )
        self.honcho.answers[("POST", "/v3/workspaces/shared/conclusions/list")] = (
            200,
            {"items": [], "next_page": None},
        )
        calls: dict[str, Callable[[], object]] = {
            "/workspaces": routes.list_workspaces,
            "/peers": lambda: routes.list_peers(key, cursor="cursor-2"),
            "/scopes": lambda: routes.list_scopes(key),
            "/sessions": lambda: (
                routes.list_sessions(everything.model_copy(update={"workspace": key})),
                routes.list_sessions(
                    everything.model_copy(update={"workspace": key, "q": None})
                ),
            ),
            "/summaries": lambda: routes.list_summaries(key, ["lisbon"]),
            "/session": lambda: (
                routes.show_session(key, "lisbon"),
                routes.show_session(key, "lisbon", cursor="messages-2"),
            ),
            "/conclusions": lambda: (
                routes.list_conclusions(conclusions),
                routes.list_conclusions(conclusions.model_copy(update={"q": "s"})),
            ),
            "/conclusion": lambda: routes.show_conclusion(key, "derived"),
            "/dreams": lambda: (
                routes.list_dreams(dreams),
                routes.list_dreams(
                    dreams.model_copy(update={"q": "s", "type": "omni"})
                ),
            ),
            "/dream": lambda: routes.show_dream(key, "d1"),
            "/search": lambda: routes.find_messages(
                MessageSearchQuery(
                    workspace=key,
                    peer="sam",
                    q="s",
                    scope="sam-laptop",
                    limit=10,
                    start=datetime(2026, 1, 1, tzinfo=UTC),
                    before=datetime(2027, 1, 1, tzinfo=UTC),
                )
            ),
            "/profile": lambda: routes.show_profile(key, "sam"),
        }
        dreams = DreamsQuery(
            workspace=key,
            peer="sam",
            direction="made",
            start=datetime(2026, 1, 1, tzinfo=UTC),
            before=datetime(2027, 1, 1, tzinfo=UTC),
        )
        self.honcho.answers[("POST", "/v3/workspaces/shared/dreams/list")] = (
            200,
            {
                "items": [
                    {
                        "id": "d1",
                        "dream_type": "omni",
                        "started_at": "2026-12-01T03:20:00Z",
                    }
                ]
            },
        )
        self.honcho.answers[("GET", "/v3/workspaces/shared/dreams/d1")] = (
            200,
            {"id": "d1", "created": [], "removed": []},
        )
        self.honcho.answers[("POST", "/v3/workspaces/shared/peers/sam/search")] = (
            200,
            [],
        )
        made = {"created_at": "2026-12-05T01:50:40Z", "observer_id": "hermes"}
        self.honcho.answers[("GET", "/v3/workspaces/shared/conclusions/derived")] = (
            200,
            made | {"id": "derived", "level": "deductive", "source_ids": ["cited"]},
        )
        self.honcho.answers[("GET", "/v3/workspaces/shared/conclusions/cited")] = (
            200,
            made
            | {"id": "cited", "session_id": "lisbon", "source_message_ids": ["m1"]},
        )
        self.honcho.answers[
            ("POST", "/v3/workspaces/shared/peers/sam/representation")
        ] = (
            200,
            {"representation": ""},
        )
        paths = {r.path for r in routes.router.routes if isinstance(r, APIRoute)}
        self.assertEqual(paths, set(calls), "every route is called below")
        searched: list[str] = []
        with self.environment():
            for path, call in calls.items():
                before = len(self.honcho.requests)
                _ = call()
                new = self.honcho.requests[before:]
                if any(PAID_SEARCH.fullmatch(r.path) for r in new):
                    searched.append(path)
        self.assertEqual(searched, ["/search"], "only /search runs the paid search")
        self.assertTrue(self.honcho.requests)
        for request in self.honcho.requests:
            allowed = any(
                m == request.method and p.fullmatch(request.path) for m, p in ALLOWLIST
            )
            self.assertTrue(
                allowed, f"{request.method} {request.path} is not allowlisted"
            )
            # A representation's search query would cost Honcho an embedding call
            if request.path.endswith("/representation"):
                self.assertNotIn("search_query", f"{request.query}{request.body}")


if __name__ == "__main__":
    _ = unittest.main()
