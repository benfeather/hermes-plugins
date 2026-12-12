import unittest

from honcho_answers import PEERS
from honcho_browser import workspace_routes
from route_helpers import body, closed_port, paged
from routes_case import RoutesCase


class WorkspaceRoutesTest(RoutesCase):
    def test_lists_each_workspace_once_named_by_its_profiles_without_server_or_key(
        self,
    ) -> None:
        with self.environment():
            response = workspace_routes.list_workspaces()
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
        refusal = self.refused(workspace_routes.list_workspaces)
        self.assertEqual(refusal.status_code, 503)
        self.assertIn("not configured", str(refusal.detail))

    def test_lists_the_workspaces_peers_flagging_the_default(self) -> None:
        key = self.workspace_key()
        with self.environment():
            peers = body(workspace_routes.list_peers(key))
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
            peers = body(workspace_routes.list_peers(key, cursor="cursor-2"))
        self.assertIsNone(peers["nextCursor"])
        self.assertEqual(self.honcho.requests[0].query["cursor"], "cursor-2")

    def test_sends_no_credentials_when_no_profile_has_a_key(self) -> None:
        (self.home / "profiles" / "coder" / "honcho.json").unlink()
        with self.environment():
            _ = workspace_routes.list_peers(self.workspace_key())
        self.assertIsNone(self.honcho.requests[0].authorization)

    def test_refuses_an_unknown_workspace(self) -> None:
        self.assertEqual(
            self.refused(lambda: workspace_routes.list_peers("unknown")).status_code,
            404,
        )
        self.assertEqual(self.honcho.requests, [])

    def test_reports_expired_credentials(self) -> None:
        self.honcho.answers[("POST", PEERS)] = (401, {"detail": "Unauthorized"})
        key = self.workspace_key()
        refusal = self.refused(lambda: workspace_routes.list_peers(key))
        self.assertEqual(
            refusal.detail, "Honcho credentials expired; use Hermes to refresh."
        )

    def test_reports_any_other_honcho_error(self) -> None:
        self.honcho.answers[("POST", PEERS)] = (500, {"detail": "Boom"})
        key = self.workspace_key()
        self.assertEqual(
            self.refused(lambda: workspace_routes.list_peers(key)).status_code, 502
        )

    def test_reports_a_malformed_honcho_answer(self) -> None:
        self.honcho.answers[("POST", PEERS)] = (200, {"items": "none"})
        key = self.workspace_key()
        self.assertEqual(
            self.refused(lambda: workspace_routes.list_peers(key)).status_code, 502
        )

    def test_reports_an_unreachable_honcho(self) -> None:
        self.profile(None, "hermes", {"baseUrl": f"http://127.0.0.1:{closed_port()}"})
        (self.home / "profiles" / "coder" / "honcho.json").unlink()
        key = self.workspace_key()
        refusal = self.refused(lambda: workspace_routes.list_peers(key))
        self.assertEqual(refusal.status_code, 502)
        self.assertIn("unreachable", str(refusal.detail))

    def test_lists_the_workspaces_scopes_by_name_from_its_scope_peers(self) -> None:
        self.honcho.answers[("POST", PEERS)] = paged(
            {
                "": {"items": [{"id": "scope.sam-laptop"}], "next_page": "more"},
                "more": {"items": [{"id": "scope.hermes-plugins"}], "next_page": None},
            }
        )
        key = self.workspace_key()
        with self.environment():
            scopes = body(workspace_routes.list_scopes(key))
        self.assertEqual(scopes, {"scopes": ["sam-laptop", "hermes-plugins"]})
        self.assertEqual(
            [r.body for r in self.honcho.requests], [{"kind": "scope"}] * 2
        )


if __name__ == "__main__":
    _ = unittest.main()
