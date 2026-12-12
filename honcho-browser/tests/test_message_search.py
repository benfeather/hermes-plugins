import unittest
from datetime import UTC, datetime
from typing import cast, override

from fake_honcho import Reply, Request
from honcho_browser import routes
from honcho_browser.message_search import MessageSearchQuery
from routes_case import LAPTOP_SESSIONS, RoutesCase, body

SAM_SEARCH = "/v3/workspaces/shared/peers/sam/search"
SOURDOUGH = {
    "id": "m7",
    "content": "My sourdough starter died.",
    "peer_id": "sam",
    "session_id": "bread",
    "metadata": {"secret": "unshown"},
    "created_at": "2026-09-12T08:45:00Z",
    "workspace_id": "shared",
    "token_count": 6,
}


def answered(request: Request) -> Reply:
    """Honcho's peer search, as far as the backend needs it: one match, whatever is asked."""
    del request
    return 200, [SOURDOUGH]


class MessageSearchTest(RoutesCase):
    @override
    def setUp(self) -> None:
        super().setUp()
        self.honcho.answers[("POST", SAM_SEARCH)] = answered

    def search(self, **fields: object) -> dict[str, object]:
        """`/search` for sam in the configured workspace, with `fields`."""
        key = self.workspace_key()
        query = MessageSearchQuery(
            workspace=key, peer="sam", q="sourdough", limit=25
        )
        with self.environment():
            return body(routes.find_messages(query.model_copy(update=fields)))

    def sent(self) -> dict[str, object]:
        """The body of the one search Honcho received."""
        [request] = [r for r in self.honcho.requests if r.path == SAM_SEARCH]
        return cast("dict[str, object]", request.body)

    def test_searches_the_peers_messages_once_with_only_the_fields_the_table_shows(
        self,
    ) -> None:
        self.chats[self.home] = {"bread": "Baking"}
        found = self.search()
        self.assertEqual(
            found["messages"],
            [
                {
                    "id": "m7",
                    "peer": "sam",
                    "content": "My sourdough starter died.",
                    "sessionId": "bread",
                    "title": "Baking",
                    "createdAt": "2026-09-12T08:45:00Z",
                }
            ],
        )
        self.assertEqual(self.sent(), {"query": "sourdough", "limit": 25})

    def test_sends_the_session_dates_and_limit_as_honchos_filters(self) -> None:
        _ = self.search(
            session="bread",
            start=datetime(2026, 9, 1, tzinfo=UTC),
            before=datetime(2026, 10, 1, tzinfo=UTC),
            limit=100,
        )
        self.assertEqual(
            self.sent(),
            {
                "query": "sourdough",
                "limit": 100,
                "filters": {
                    "session_id": "bread",
                    "created_at": {
                        "gte": "2026-09-01T00:00:00+00:00",
                        "lt": "2026-10-01T00:00:00+00:00",
                    },
                },
            },
        )

    def test_narrows_a_scope_to_its_member_sessions(self) -> None:
        self.honcho.answers[("POST", LAPTOP_SESSIONS)] = (
            200,
            {"items": [{"id": "lisbon"}, {"id": "bread"}], "next_page": None},
        )
        _ = self.search(scope="sam-laptop")
        self.assertEqual(
            self.sent()["filters"], {"session_id": {"in": ["bread", "lisbon"]}}
        )

    def test_finds_nothing_without_asking_honcho_when_the_scope_lacks_the_session(
        self,
    ) -> None:
        self.honcho.answers[("POST", LAPTOP_SESSIONS)] = (
            200,
            {"items": [{"id": "lisbon"}], "next_page": None},
        )
        self.assertEqual(self.search(scope="sam-laptop", session="bread")["messages"], [])
        self.assertNotIn(SAM_SEARCH, [r.path for r in self.honcho.requests])

    def test_reads_the_result_count_from_the_query_string_within_honchos_bounds(
        self,
    ) -> None:
        fields = {"workspace": "", "peer": "sam", "q": "x"}
        read = MessageSearchQuery.model_validate(fields | {"limit": "10"})
        self.assertEqual(read.limit, 10)
        with self.assertRaises(ValueError):
            _ = MessageSearchQuery.model_validate(fields | {"limit": "101"})

    def test_reports_a_malformed_honcho_answer(self) -> None:
        self.honcho.answers[("POST", SAM_SEARCH)] = (200, {"items": []})
        refusal = self.refused(
            lambda: routes.find_messages(
                MessageSearchQuery(
                    workspace=self.workspace_key(), peer="sam", q="x", limit=10
                )
            )
        )
        self.assertEqual(refusal.status_code, 502)


if __name__ == "__main__":
    _ = unittest.main()
