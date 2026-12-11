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

from fake_honcho import FakeHoncho
from fastapi import HTTPException
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from honcho_browser import routes

# Every Honcho call the backend may make (the spec's allowlist, as far as the routes so far need it)
ALLOWLIST = [
    ("POST", re.compile(r"/v3/workspaces/[^/]+/peers/list")),
]
PEERS = "/v3/workspaces/shared/peers/list"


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
        self.honcho.answers[("POST", PEERS)] = (
            200,
            {"items": [{"id": "sam"}, {"id": "hermes"}], "next_page": "cursor-2"},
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
        self.assertEqual(request.query, {"size": "50", "cursor": ""})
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

    def test_no_route_calls_honcho_outside_the_allowlist(self) -> None:
        key = self.workspace_key()
        calls: dict[str, Callable[[], object]] = {
            "/workspaces": routes.list_workspaces,
            "/peers": lambda: routes.list_peers(key, cursor="cursor-2"),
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
