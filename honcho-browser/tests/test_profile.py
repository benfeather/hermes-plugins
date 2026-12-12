import threading
import unittest
from typing import override

from fake_honcho import Answer, Reply, Request
from honcho_browser import routes
from routes_case import RoutesCase, body

SAM = "/v3/workspaces/shared/peers/sam"
CARD = ("GET", f"{SAM}/card")
REPRESENTATION = ("POST", f"{SAM}/representation")


class ProfileTest(RoutesCase):
    """Sam's profile: a card of two facts and a rendered representation."""

    @override
    def setUp(self) -> None:
        super().setUp()
        self.honcho.answers[CARD] = (200, {"peer_card": ["Name: Sam", "Vegetarian"]})
        self.honcho.answers[REPRESENTATION] = (
            200,
            {"representation": "## Explicit Observations\n\nSam runs."},
        )

    def shown(self, peer: str = "sam") -> dict[str, object]:
        key = self.workspace_key()
        with self.environment():
            return body(routes.show_profile(key, peer))

    def test_shows_the_peers_card_and_representation(self) -> None:
        self.assertEqual(
            self.shown(),
            {
                "card": ["Name: Sam", "Vegetarian"],
                "representation": "## Explicit Observations\n\nSam runs.",
            },
        )

    def test_shows_a_peer_with_no_card_or_representation_yet_as_empty(self) -> None:
        self.honcho.answers[CARD] = (200, {"peer_card": None})
        self.honcho.answers[REPRESENTATION] = (200, {"representation": ""})
        self.assertEqual(self.shown(), {"card": [], "representation": ""})

    def test_shows_a_peer_honcho_does_not_have_as_empty(self) -> None:
        del self.honcho.answers[CARD]
        self.honcho.answers[REPRESENTATION] = (200, {"representation": ""})
        self.assertEqual(self.shown(), {"card": [], "representation": ""})

    def test_sends_the_card_and_representation_calls_concurrently(self) -> None:
        # Each call answers only once both have arrived, which sequential calls never do
        arrived = threading.Barrier(2, timeout=2)
        for call in (CARD, REPRESENTATION):
            answer = self.honcho.answers[call]

            def together(request: Request, answer: Answer = answer) -> Reply:
                _ = arrived.wait()
                return answer if isinstance(answer, tuple) else answer(request)

            self.honcho.answers[call] = together
        self.assertEqual(self.shown()["card"], ["Name: Sam", "Vegetarian"])

    def test_shows_a_repeated_fact_once(self) -> None:
        self.honcho.answers[CARD] = (200, {"peer_card": ["Vegetarian", "Vegetarian"]})
        self.assertEqual(self.shown()["card"], ["Vegetarian"])

    def test_still_fails_when_honcho_fails_otherwise(self) -> None:
        self.honcho.answers[REPRESENTATION] = (500, {})
        key = self.workspace_key()
        refusal = self.refused(lambda: routes.show_profile(key, "sam"))
        self.assertEqual(refusal.status_code, 502)


if __name__ == "__main__":
    _ = unittest.main()
