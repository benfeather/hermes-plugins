import unittest
from typing import cast

from honcho_browser.routes import SessionsQuery
from routes_case import SAM_SESSIONS, RoutesCase


class SessionTitlesTest(RoutesCase):
    def list_titles(self, *ids: str) -> list[object]:
        """The titles `/sessions` gives sam's sessions when Honcho lists `ids`."""
        self.honcho.answers[("POST", SAM_SESSIONS)] = (
            200,
            {
                "items": [
                    {"id": session, "created_at": "2026-10-03T19:12:00Z"}
                    for session in ids
                ],
                "next_page": None,
            },
        )
        rows = self.sessions(SessionsQuery(workspace="", peer="sam"))["sessions"]
        return [row["title"] for row in cast("list[dict[str, object]]", rows)]

    def test_titles_a_session_with_its_hermes_chat_in_any_profile_of_the_workspace(
        self,
    ) -> None:
        self.chats[self.home] = {"20261003_191204_8c2f1a": "Lisbon trip"}
        self.chats[self.home / "profiles" / "coder"] = {"20261020_2133": "Flaky CI"}
        self.assertEqual(
            self.list_titles("20261003_191204_8c2f1a", "20261020_2133"),
            ["Lisbon trip", "Flaky CI"],
        )

    def test_leaves_a_session_hermes_does_not_know_untitled(self) -> None:
        self.chats[self.home] = {"20261003_191204_8c2f1a": "Lisbon trip"}
        self.assertEqual(self.list_titles("elsewhere"), [None])

    def test_finds_the_chat_behind_an_id_honchos_plugin_sanitised(self) -> None:
        gateway_key = "agent:main:telegram:dm:42"
        long_key = "agent:main:matrix:room:" + "!abc:example.org/" * 8
        self.chats[self.home] = {gateway_key: "Telegram", long_key: "Matrix"}
        # As Honcho's plugin names it: sanitised, then cut to 100 characters with a hash of the key
        long_id = "agent-main-matrix-room-abc-example-org-abc-example-org-abc-example-org-abc-example-org-abc-cfd82840"
        self.assertEqual(
            self.list_titles("agent-main-telegram-dm-42", long_id),
            ["Telegram", "Matrix"],
        )


if __name__ == "__main__":
    _ = unittest.main()
