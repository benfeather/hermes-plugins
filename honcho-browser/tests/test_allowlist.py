import unittest
from collections.abc import Callable
from typing import cast, override

from fake_honcho import Request
from fastapi import FastAPI
from honcho_answers import ALLOWLIST, LAPTOP_SESSIONS, PAID_SEARCH, SAM_SESSIONS
from honcho_browser import routes
from route_calls import answer_every_route, every_route_call
from routes_case import RoutesCase


class AllowlistTest(RoutesCase):
    """Every route, called with every filter, stays within Honcho's read-only allowlist."""

    calls: dict[str, Callable[[], object]]

    def __init__(self, methodName: str = "runTest") -> None:
        super().__init__(methodName)
        self.calls = {}

    @override
    def setUp(self) -> None:
        super().setUp()
        self.honcho.answers[("POST", LAPTOP_SESSIONS)] = (
            200,
            {"items": [{"id": "lisbon"}], "next_page": None},
        )
        self.honcho.answers[("POST", SAM_SESSIONS)] = (
            200,
            {"items": [{"id": "lisbon", "created_at": "2026-10-03T19:12:00Z"}]},
        )
        answer_every_route(self.honcho)
        self.calls = every_route_call(self.workspace_key())

    def called(self) -> dict[str, list[Request]]:
        made: dict[str, list[Request]] = {}
        with self.environment():
            for path, call in self.calls.items():
                before = len(self.honcho.requests)
                _ = call()
                made[path] = self.honcho.requests[before:]
        return made

    def test_calls_every_route(self) -> None:
        app = FastAPI()
        app.include_router(routes.router)
        paths = cast("dict[str, object]", app.openapi()["paths"])
        self.assertEqual(set(paths), set(self.calls))

    def test_no_route_calls_honcho_outside_the_allowlist(self) -> None:
        requests = [r for made in self.called().values() for r in made]
        self.assertTrue(requests)
        for request in requests:
            allowed = any(
                m == request.method and p.fullmatch(request.path) for m, p in ALLOWLIST
            )
            self.assertTrue(
                allowed, f"{request.method} {request.path} is not allowlisted"
            )

    def test_only_search_runs_the_paid_search(self) -> None:
        searched = [
            path
            for path, made in self.called().items()
            if any(PAID_SEARCH.fullmatch(r.path) for r in made)
        ]
        self.assertEqual(searched, ["/search"])

    def test_asks_for_the_representation_without_a_search_query(self) -> None:
        asked = [
            r for r in self.called()["/profile"] if r.path.endswith("/representation")
        ]
        self.assertTrue(asked)
        for request in asked:
            self.assertNotIn("search_query", f"{request.query}{request.body}")


if __name__ == "__main__":
    _ = unittest.main()
