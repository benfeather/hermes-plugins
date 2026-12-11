import threading
import unittest
from datetime import UTC, datetime
from typing import cast, override

from fake_honcho import Reply, Request
from honcho_browser import routes
from honcho_browser.routes import SessionsQuery
from routes_case import LAPTOP_SESSIONS, SAM_SESSIONS, RoutesCase, body, paged

SESSIONS = "/v3/workspaces/shared/sessions"
# A session's start and its short and long summaries
Summarised = tuple[str, str | None, str | None]
# sam's sessions, newest first
SAM: dict[str, Summarised] = {
    "ci": ("2026-10-20T21:33:00Z", None, None),
    "bread": ("2026-10-12T08:45:00Z", "Sam's sourdough is flat.", None),
    "lisbon": (
        "2026-10-03T19:12:00Z",
        "Planned days in Portugal.",
        "Tram 28 up hills.",
    ),
}


def summaries(session: str, short: str | None, long: str | None) -> Reply:
    """Honcho's answer to a session's `/summaries`."""

    def summary(content: str | None) -> object:
        return content and {"content": content, "summary_type": "short"}

    return (
        200,
        {"id": session, "short_summary": summary(short), "long_summary": summary(long)},
    )


class SessionSearchTest(RoutesCase):
    @override
    def setUp(self) -> None:
        super().setUp()
        self.chats[self.home] = {"lisbon": "Lisbon trip"}
        self.chats[self.home / "profiles" / "coder"] = {"ci": "Flaky CI"}
        self.answer_sam(SAM)

    def answer_sam(self, sessions: dict[str, Summarised]) -> None:
        """Honcho's answers for sam's `sessions`, listed over two pages."""
        items = [
            {"id": s, "created_at": start} for s, (start, _, _) in sessions.items()
        ]
        self.honcho.answers[("POST", SAM_SESSIONS)] = paged(
            {
                "": {"items": items[:1], "next_page": "more"},
                "more": {"items": items[1:], "next_page": None},
            }
        )
        for session, (_, short, long) in sessions.items():
            path = f"{SESSIONS}/{session}/summaries"
            self.honcho.answers[("GET", path)] = summaries(session, short, long)

    def found(self, q: str, epoch: str = "1", **filters: object) -> list[object]:
        """The IDs of sam's sessions `/sessions` finds for the text `q`, with `filters`."""
        query = SessionsQuery(workspace="", peer="sam", q=q, epoch=epoch)
        page = self.sessions(query.model_copy(update=filters))
        rows = cast("list[dict[str, object]]", page["sessions"])
        return [row["id"] for row in rows]

    def answer_together(self, sessions: list[str]) -> None:
        """Makes each of `sessions`' `/summaries` answer only once all have arrived."""
        arrived = threading.Barrier(len(sessions), timeout=2)
        for session in sessions:
            key = ("GET", f"{SESSIONS}/{session}/summaries")
            answer = self.honcho.answers[key]

            def together(request: Request, answer: object = answer) -> Reply:
                del request
                _ = arrived.wait()
                return cast("Reply", answer)

            self.honcho.answers[key] = together

    def test_lists_a_pages_summaries_by_session(self) -> None:
        key = self.workspace_key()
        with self.environment():
            found = body(routes.list_summaries(key, ["bread", "lisbon"]))
        self.assertEqual(
            found,
            {
                "summaries": [
                    {"id": "bread", "short": "Sam's sourdough is flat.", "long": None},
                    {
                        "id": "lisbon",
                        "short": "Planned days in Portugal.",
                        "long": "Tram 28 up hills.",
                    },
                ]
            },
        )

    def test_fetches_a_pages_summaries_concurrently(self) -> None:
        self.answer_together(["bread", "lisbon"])
        key = self.workspace_key()
        with self.environment():
            found = body(routes.list_summaries(key, ["bread", "lisbon"]))
        self.assertEqual(len(cast("list[object]", found["summaries"])), 2)

    def test_finds_sessions_by_title_or_either_summary_ignoring_case(self) -> None:
        self.assertEqual(self.found("LISBON"), ["lisbon"])
        self.assertEqual(self.found("sourdough"), ["bread"])
        self.assertEqual(self.found("tram 28"), ["lisbon"])
        self.assertEqual(self.found("flaky"), ["ci"])
        self.assertEqual(self.found("a"), ["ci", "bread", "lisbon"])
        self.assertEqual(self.found("hiking"), [])

    def test_gives_found_sessions_their_titles(self) -> None:
        page = self.sessions(SessionsQuery(workspace="", peer="sam", q="Portugal"))
        self.assertEqual(
            page,
            {
                "sessions": [
                    {
                        "id": "lisbon",
                        "createdAt": "2026-10-03T19:12:00Z",
                        "title": "Lisbon trip",
                    }
                ],
                "nextCursor": None,
            },
        )

    def test_fetches_every_sessions_summaries_concurrently_to_search_them(self) -> None:
        self.answer_together(list(SAM))
        self.assertEqual(self.found("sourdough"), ["bread"])

    def test_searches_again_without_calling_honcho(self) -> None:
        _ = self.found("sourdough")
        self.honcho.requests.clear()
        self.assertEqual(self.found("tram"), ["lisbon"])
        self.assertEqual(self.honcho.requests, [])

    def test_searches_summaries_afresh_after_a_refresh(self) -> None:
        _ = self.found("sourdough", epoch="1")
        self.answer_sam(SAM | {"bread": (SAM["bread"][0], "Sam's rye rose.", None)})
        self.assertEqual(self.found("rye", epoch="1"), [])
        self.assertEqual(self.found("rye", epoch="2"), ["bread"])

    def test_keeps_each_peers_summaries_apart(self) -> None:
        _ = self.found("sourdough")
        self.honcho.answers[("POST", "/v3/workspaces/shared/peers/maya/sessions")] = (
            200,
            {"items": [], "next_page": None},
        )
        self.assertEqual(self.found("sourdough", peer="maya"), [])

    def test_narrows_a_search_by_scope_and_start(self) -> None:
        self.honcho.answers[("POST", LAPTOP_SESSIONS)] = (
            200,
            {"items": [{"id": "bread"}, {"id": "lisbon"}], "next_page": None},
        )
        self.assertEqual(
            self.found(
                "a",
                scope="sam-laptop",
                start=datetime(2026, 10, 5, tzinfo=UTC),
                before=datetime(2026, 10, 21, tzinfo=UTC),
            ),
            ["bread"],
        )

    def test_pages_through_what_a_search_finds(self) -> None:
        many: dict[str, Summarised] = {
            f"s{n:03}": (f"2026-10-01T00:00:{n % 60:02}Z", "Bread again.", None)
            for n in range(60)
        }
        self.answer_sam(many)
        query = SessionsQuery(workspace="", peer="sam", q="bread", epoch="1")
        first = self.sessions(query)
        rest = self.sessions(
            query.model_copy(update={"cursor": cast("str", first["nextCursor"])})
        )
        ids = [
            cast("dict[str, str]", row)["id"]
            for page in (first, rest)
            for row in cast("list[object]", page["sessions"])
        ]
        self.assertEqual(ids, list(many))
        self.assertIsNone(rest["nextCursor"])


if __name__ == "__main__":
    _ = unittest.main()
