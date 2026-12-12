import threading
import unittest
from datetime import UTC, datetime

from fake_honcho import Answer, Reply, Request
from honcho_answers import (
    DETAIL_CALLS,
    LAPTOP_SESSIONS,
    LISBON,
    SAM_SESSIONS,
    SESSION_LIST,
)
from honcho_browser import session_routes
from honcho_browser.sessions import SessionsQuery
from route_helpers import body, paged
from routes_case import RoutesCase


class SessionRoutesTest(RoutesCase):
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

    def session(self, cursor: str | None = None) -> dict[str, object]:
        key = self.workspace_key()
        with self.environment():
            return body(session_routes.show_session(key, "lisbon", cursor))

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
        refusal = self.refused(lambda: session_routes.show_session(key, "lisbon"))
        self.assertEqual(refusal.status_code, 404)


if __name__ == "__main__":
    _ = unittest.main()
