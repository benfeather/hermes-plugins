import unittest
from collections.abc import Callable, Sequence
from datetime import UTC, datetime
from typing import cast, override

from fake_honcho import Reply, Request
from honcho_browser import routes
from honcho_browser.dreams import DreamsQuery
from routes_case import RoutesCase, body

DREAMS = "/v3/workspaces/shared/dreams/list"
# Dream runs about or by sam, newest first: ID, type, observer, observed, started at, and the
# content of the conclusions each created and removed
Run = tuple[str, str, str, str, str, list[str], list[str]]
RUNS: list[Run] = [
    (
        "d4",
        "omni",
        "hermes",
        "sam",
        "2026-12-01T03:20:00Z",
        ["Sam's bread fails in the cold."],
        ["Sam's starter is weak.", "Sam bakes daily."],
    ),
    ("d3", "card_refresh", "hermes", "sam", "2026-11-20T04:05:00Z", [], []),
    (
        "d2",
        "omni",
        "sam",
        "hermes",
        "2026-11-10T02:40:00Z",
        ["Hermes likes trams."],
        [],
    ),
    ("d1", "omni", "coder", "sam", "2026-10-30T03:10:00Z", ["Sam runs mornings."], []),
]


def _held(run: Run, body: dict[str, object]) -> bool:
    """Whether Honcho's dream list body (its peer filters and the `started_at` filter) holds `run`."""
    _, _, observer, observed, started_at, _, _ = run
    filters = cast("dict[str, object]", body.get("filters") or {})
    started = cast("dict[str, str]", filters.get("started_at", {}))
    instant = datetime.fromisoformat(started_at)
    return (
        body.get("observer_id", observer) == observer
        and body.get("observed_id", observed) == observed
        and ("gte" not in started or instant >= datetime.fromisoformat(started["gte"]))
        and ("lt" not in started or instant < datetime.fromisoformat(started["lt"]))
    )


def _listed(run: Run) -> dict[str, object]:
    id, dream_type, observer, observed, started_at, created, removed = run
    return {
        "id": id,
        "dream_type": dream_type,
        "observer_id": observer,
        "observed_id": observed,
        "trigger_reason": "manual",
        "status": "completed",
        "created_count": len(created),
        "removed_count": len(removed),
        "peer_card_updated": False,
        "started_at": started_at,
        "finished_at": None,
        "pruned_at": None,
    }


def honcho_list(runs: Sequence[Run]) -> Callable[[Request], Reply]:
    """Honcho's `dreams/list`: what its filters hold, newest first, one run to the first page."""

    def answer(request: Request) -> Reply:
        held = [
            _listed(r)
            for r in runs
            if _held(r, cast("dict[str, object]", request.body))
        ]
        if request.query.get("cursor"):
            return 200, {"items": held[1:], "next_page": None}
        return 200, {"items": held[:1], "next_page": "more" if held[1:] else None}

    return answer


def _ref(id: str, content: str | None, status: str = "current") -> dict[str, object]:
    return {
        "id": id,
        "content": content,
        "level": None if content is None else "explicit",
        "status": status,
        "removed_in_run": "d9" if status == "removed" else None,
    }


def honcho_detail(run: Run) -> dict[str, object]:
    """Honcho's `GET dreams/{id}`: each created conclusion resting on one premise."""
    id, _, _, _, _, created, removed = run
    return _listed(run) | {
        "created": [
            {
                "conclusion": _ref(f"{id}-c{n}", content),
                "sources": [_ref(f"{id}-p{n}", "A premise.")],
                "specialist": "deduction",
            }
            for n, content in enumerate(created)
        ],
        "removed": [
            {
                "id": f"{id}-r{n}",
                "content": content,
                "level": "explicit",
                "replaced_by": None,
                "specialist": None,
            }
            for n, content in enumerate(removed)
        ],
        "peer_card": None,
    }


class DreamsTest(RoutesCase):
    @override
    def setUp(self) -> None:
        super().setUp()
        self.answer_runs(RUNS)

    def answer_runs(self, runs: Sequence[Run]) -> None:
        self.honcho.answers[("POST", DREAMS)] = honcho_list(runs)
        for run in runs:
            path = f"/v3/workspaces/shared/dreams/{run[0]}"
            self.honcho.answers[("GET", path)] = (200, honcho_detail(run))

    def dreams(self, **filters: object) -> dict[str, object]:
        """`/dreams` for sam in the configured workspace, with `filters`."""
        key = self.workspace_key()
        query = DreamsQuery(workspace=key, peer="sam")
        with self.environment():
            return body(routes.list_dreams(query.model_copy(update=filters)))

    def found(self, **filters: object) -> list[object]:
        """The IDs of every run `/dreams` lists for sam with `filters`, page by page."""
        ids: list[object] = []
        cursor: object = None
        while True:
            page = self.dreams(cursor=cursor, **filters)
            ids += [
                row["id"] for row in cast("list[dict[str, object]]", page["dreams"])
            ]
            cursor = page["nextCursor"]
            if cursor is None:
                return ids

    def dream(self, id: str) -> dict[str, object]:
        key = self.workspace_key()
        with self.environment():
            return body(routes.show_dream(key, id))

    def test_lists_runs_about_the_peer_newest_first_in_pages_of_50(self) -> None:
        page = self.dreams()
        self.assertEqual(
            page["dreams"],
            [
                {
                    "id": "d4",
                    "type": "omni",
                    "observer": "hermes",
                    "observed": "sam",
                    "status": "completed",
                    "startedAt": "2026-12-01T03:20:00Z",
                    "created": 1,
                    "removed": 2,
                }
            ],
        )
        self.assertEqual(page["nextCursor"], "more")
        [request] = self.honcho.requests
        self.assertEqual(request.body, {"observed_id": "sam"})
        self.assertEqual(request.query["size"], "50")
        self.assertEqual(self.found(), ["d4", "d3", "d1"])

    def test_lists_the_runs_by_the_peer(self) -> None:
        self.assertEqual(self.found(direction="made"), ["d2"])

    def test_filters_by_start_through_honcho(self) -> None:
        november = datetime(2026, 11, 1, tzinfo=UTC)
        december = datetime(2026, 12, 1, tzinfo=UTC)
        self.assertEqual(self.found(start=november, before=december), ["d3"])
        self.assertEqual(
            cast("dict[str, object]", self.honcho.requests[-1].body)["filters"],
            {"started_at": {"gte": november.isoformat(), "lt": december.isoformat()}},
        )

    def test_filters_by_type_within_the_other_filters(self) -> None:
        self.assertEqual(self.found(type="omni"), ["d4", "d1"])
        self.assertEqual(self.found(type="card_refresh"), ["d3"])
        before = datetime(2026, 11, 1, tzinfo=UTC)
        self.assertEqual(self.found(type="omni", before=before), ["d1"])
        self.assertEqual(self.found(type="omni", direction="made"), ["d2"])

    def test_finds_runs_by_their_conclusions_text_ignoring_case(self) -> None:
        self.assertEqual(self.found(q="BREAD"), ["d4"])
        self.assertEqual(self.found(q="starter"), ["d4"], "a removed conclusion")
        self.assertEqual(self.found(q="sam", type="omni"), ["d4", "d1"])
        self.assertEqual(self.found(q="premise"), [], "premises are not the run's own")

    def test_searches_again_without_calling_honcho(self) -> None:
        _ = self.found(q="bread", epoch="1")
        self.honcho.requests.clear()
        self.assertEqual(self.found(q="mornings", epoch="1"), ["d1"])
        self.assertEqual(self.found(type="omni", epoch="1"), ["d4", "d1"])
        self.assertEqual(self.honcho.requests, [])

    def test_gathers_runs_afresh_after_a_refresh(self) -> None:
        _ = self.found(q="sam", epoch="1")
        new: Run = (
            "d5",
            "omni",
            "hermes",
            "sam",
            "2026-12-02T00:00:00Z",
            ["Sam rows."],
            [],
        )
        self.answer_runs([new, *RUNS])
        self.assertEqual(self.found(q="rows", epoch="1"), [])
        self.assertEqual(self.found(q="rows", epoch="2"), ["d5"])

    def test_shows_a_run_with_what_it_created_and_removed(self) -> None:
        shown = self.dream("d4")
        self.assertEqual(
            shown["dream"],
            {
                "id": "d4",
                "type": "omni",
                "observer": "hermes",
                "observed": "sam",
                "status": "completed",
                "startedAt": "2026-12-01T03:20:00Z",
                "created": 1,
                "removed": 2,
                "trigger": "manual",
                "finishedAt": None,
            },
        )
        self.assertEqual(
            shown["created"],
            [
                {
                    "conclusion": {
                        "id": "d4-c0",
                        "content": "Sam's bread fails in the cold.",
                        "level": "explicit",
                        "status": "current",
                        "removedInRun": None,
                    },
                    "premises": [
                        {
                            "id": "d4-p0",
                            "content": "A premise.",
                            "level": "explicit",
                            "status": "current",
                            "removedInRun": None,
                        }
                    ],
                }
            ],
        )
        self.assertEqual(
            shown["removed"],
            [
                {
                    "id": "d4-r0",
                    "content": "Sam's starter is weak.",
                    "level": "explicit",
                    "replacedBy": None,
                },
                {
                    "id": "d4-r1",
                    "content": "Sam bakes daily.",
                    "level": "explicit",
                    "replacedBy": None,
                },
            ],
        )

    def test_names_the_run_that_removed_a_conclusion(self) -> None:
        detail = honcho_detail(RUNS[0])
        detail["created"] = [
            {
                "conclusion": _ref("gone", None, "unavailable"),
                "sources": [_ref("old", "Old.", "removed")],
            }
        ]
        self.honcho.answers[("GET", "/v3/workspaces/shared/dreams/d4")] = (200, detail)
        [created] = cast("list[dict[str, object]]", self.dream("d4")["created"])
        conclusion = cast("dict[str, object]", created["conclusion"])
        self.assertEqual(conclusion["status"], "unavailable")
        self.assertIsNone(conclusion["content"])
        [premise] = cast("list[dict[str, object]]", created["premises"])
        self.assertEqual(premise["status"], "removed")
        self.assertEqual(premise["removedInRun"], "d9")

    def test_refuses_a_run_honcho_does_not_have(self) -> None:
        key = self.workspace_key()
        refusal = self.refused(lambda: routes.show_dream(key, "nowhere"))
        self.assertEqual(refusal.status_code, 404)


if __name__ == "__main__":
    _ = unittest.main()
