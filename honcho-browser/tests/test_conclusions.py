import unittest
from collections.abc import Callable, Sequence
from datetime import UTC, datetime
from typing import cast, override

from fake_honcho import Reply, Request
from honcho_browser import routes
from honcho_browser.conclusions import ConclusionsQuery
from routes_case import RoutesCase, body

CONCLUSIONS = "/v3/workspaces/shared/conclusions/list"
# Conclusions about or by sam, newest first: ID, observer, observed, level, session, made at, content
Made = tuple[str, str, str, str, str | None, str, str]
CONCLUDED: list[Made] = [
    (
        "c4",
        "hermes",
        "sam",
        "contradiction",
        None,
        "2026-12-01T03:22:40Z",
        "Sam plans runs, yet skipped them all.",
    ),
    (
        "c3",
        "sam",
        "hermes",
        "explicit",
        "lisbon",
        "2026-10-03T19:20:00Z",
        "Hermes knows trams.",
    ),
    (
        "c2",
        "hermes",
        "sam",
        "explicit",
        "lisbon",
        "2026-10-03T19:14:00Z",
        "Sam visits Lisbon.",
    ),
    (
        "c1",
        "hermes",
        "sam",
        "deductive",
        "bread",
        "2026-09-12T08:45:00Z",
        "Sam bakes sourdough.",
    ),
]


def _held(made: Made, filters: dict[str, object]) -> bool:
    """Whether Honcho's list filters `filters` (the subset the backend sends) hold `made`."""
    _, observer, observed, level, session, created_at, _ = made
    created = cast("dict[str, str]", filters.get("created_at", {}))
    instant = datetime.fromisoformat(created_at)
    return (
        filters.get("observer_id", observer) == observer
        and filters.get("observed_id", observed) == observed
        and filters.get("level", level) == level
        and filters.get("session_id", session) == session
        and ("gte" not in created or instant >= datetime.fromisoformat(created["gte"]))
        and ("lt" not in created or instant < datetime.fromisoformat(created["lt"]))
    )


def honcho_list(concluded: Sequence[Made]) -> Callable[[Request], Reply]:
    """Honcho's `conclusions/list`: what its filters hold, newest first unless reversed, one item
    to the first page."""

    def answer(request: Request) -> Reply:
        filters = cast(
            "dict[str, object]", cast("dict[str, object]", request.body)["filters"]
        )
        held: list[dict[str, object]] = [
            {
                "id": c[0],
                "observer_id": c[1],
                "observed_id": c[2],
                "level": c[3],
                "session_id": c[4],
                "created_at": c[5],
                "content": c[6],
                "source_ids": [],
                "times_derived": 1,
            }
            for c in concluded
            if _held(c, filters)
        ]
        if request.query.get("reverse") == "true":
            held.reverse()
        if request.query.get("cursor"):
            return 200, {"items": held[1:], "next_page": None}
        return 200, {"items": held[:1], "next_page": "more" if held[1:] else None}

    return answer


class ConclusionsTest(RoutesCase):
    @override
    def setUp(self) -> None:
        super().setUp()
        self.honcho.answers[("POST", CONCLUSIONS)] = honcho_list(CONCLUDED)

    def conclusions(self, **filters: object) -> dict[str, object]:
        """`/conclusions` for sam in the configured workspace, with `filters`."""
        key = self.workspace_key()
        query = ConclusionsQuery(workspace=key, peer="sam")
        with self.environment():
            return body(routes.list_conclusions(query.model_copy(update=filters)))

    def found(self, **filters: object) -> list[object]:
        """The IDs of every conclusion `/conclusions` lists for sam with `filters`, page by page."""
        ids: list[object] = []
        cursor: object = None
        while True:
            page = self.conclusions(cursor=cursor, **filters)
            ids += [
                row["id"]
                for row in cast("list[dict[str, object]]", page["conclusions"])
            ]
            cursor = page["nextCursor"]
            if cursor is None:
                return ids

    def test_lists_conclusions_about_the_peer_newest_first_in_pages_of_50(self) -> None:
        page = self.conclusions()
        self.assertEqual(
            page["conclusions"],
            [
                {
                    "id": "c4",
                    "content": "Sam plans runs, yet skipped them all.",
                    "level": "contradiction",
                    "observer": "hermes",
                    "observed": "sam",
                    "sessionId": None,
                    "createdAt": "2026-12-01T03:22:40Z",
                }
            ],
        )
        self.assertEqual(page["nextCursor"], "more")
        [request] = self.honcho.requests
        self.assertEqual(request.body, {"filters": {"observed_id": "sam"}})
        self.assertEqual(request.query["size"], "50")
        self.assertEqual(self.found(), ["c4", "c2", "c1"])

    def test_lists_the_conclusions_the_peer_made(self) -> None:
        self.assertEqual(self.found(direction="made"), ["c3"])

    def test_filters_by_level_session_and_date_through_honcho(self) -> None:
        self.assertEqual(self.found(level="explicit"), ["c2"])
        self.assertEqual(self.found(session="bread"), ["c1"])
        october = datetime(2026, 10, 1, tzinfo=UTC)
        november = datetime(2026, 11, 1, tzinfo=UTC)
        self.assertEqual(self.found(start=october, before=november), ["c2"])

    def test_finds_conclusions_by_text_ignoring_case_within_the_other_filters(
        self,
    ) -> None:
        self.assertEqual(self.found(q="LISBON"), ["c2"])
        self.assertEqual(self.found(q="sam", level="deductive"), ["c1"])
        self.assertEqual(self.found(q="sam", session="lisbon"), ["c2"])
        before = datetime(2026, 10, 1, tzinfo=UTC)
        self.assertEqual(self.found(q="sam", before=before), ["c1"])
        self.assertEqual(self.found(q="tram", direction="made"), ["c3"])

    def test_searches_again_without_calling_honcho(self) -> None:
        _ = self.found(q="lisbon", epoch="1")
        self.honcho.requests.clear()
        self.assertEqual(self.found(q="sourdough", epoch="1"), ["c1"])
        self.assertEqual(self.honcho.requests, [])

    def test_builds_the_search_index_afresh_after_a_refresh(self) -> None:
        _ = self.found(q="sam", epoch="1")
        new: Made = (
            "c5",
            "hermes",
            "sam",
            "inductive",
            None,
            "2026-12-02T00:00:00Z",
            "Sam rows.",
        )
        self.honcho.answers[("POST", CONCLUSIONS)] = honcho_list([new, *CONCLUDED])
        self.assertEqual(self.found(q="rows", epoch="1"), [])
        self.assertEqual(self.found(q="rows", epoch="2"), ["c5"])

    def test_keeps_each_directions_index_apart(self) -> None:
        self.assertEqual(self.found(q="trams"), [])
        self.assertEqual(self.found(q="trams", direction="made"), ["c3"])

    def test_pages_through_what_a_search_finds(self) -> None:
        many = [
            (
                "x" + str(n),
                "hermes",
                "sam",
                "explicit",
                None,
                "2026-01-01T00:00:00Z",
                "Sam",
            )
            for n in range(53)
        ]
        self.honcho.answers[("POST", CONCLUSIONS)] = honcho_list(many)
        first = self.conclusions(q="sam")
        self.assertEqual(len(cast("list[object]", first["conclusions"])), 50)
        self.assertEqual(len(self.found(q="sam")), 53)


if __name__ == "__main__":
    _ = unittest.main()
