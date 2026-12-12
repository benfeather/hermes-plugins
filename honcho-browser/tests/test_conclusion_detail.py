import threading
import unittest
from typing import cast, override

from fake_honcho import Answer, Reply, Request
from honcho_browser import routes
from routes_case import RoutesCase, body

WORKSPACE = "/v3/workspaces/shared"
LISBON = f"{WORKSPACE}/sessions/lisbon/messages"


def conclusion(
    id: str,
    level: str,
    content: str,
    session: str | None = None,
    premises: list[str] | None = None,
    messages: list[str] | None = None,
) -> Reply:
    """Honcho's answer to `GET conclusions/{id}`."""
    return (
        200,
        {
            "id": id,
            "content": content,
            "observer_id": "hermes",
            "observed_id": "sam",
            "session_id": session,
            "level": level,
            "source_ids": premises or [],
            "source_message_ids": messages,
            "times_derived": 2,
            "created_at": "2026-12-05T01:50:40Z",
        },
    )


def message(id: str, peer: str, content: str) -> Reply:
    """Honcho's answer to `GET sessions/lisbon/messages/{id}`."""
    return (
        200,
        {
            "id": id,
            "content": content,
            "peer_id": peer,
            "session_id": "lisbon",
            "metadata": {},
            "created_at": "2026-10-03T19:12:00Z",
            "workspace_id": "shared",
            "token_count": 4,
        },
    )


class ConclusionDetailTest(RoutesCase):
    """A deductive conclusion `d` from the explicit `e1` and `e2`, which cite messages in `lisbon`."""

    @override
    def setUp(self) -> None:
        super().setUp()
        answers: dict[str, Answer] = {
            "conclusions/d": conclusion(
                "d", "deductive", "Sam likes\nhills.", premises=["e1", "e2"]
            ),
            "conclusions/e1": conclusion(
                "e1", "explicit", "Sam walks.", "lisbon", messages=["m1", "m2"]
            ),
            "conclusions/e2": conclusion(
                "e2", "explicit", "Sam climbs.", "lisbon", messages=["m2"]
            ),
            "sessions/lisbon/messages/m1": message("m1", "sam", "I walked\nup."),
            "sessions/lisbon/messages/m2": message("m2", "hermes", "Alfama is steep."),
        }
        for path, answer in answers.items():
            self.honcho.answers[("GET", f"{WORKSPACE}/{path}")] = answer

    def detail(self, id: str = "d") -> dict[str, object]:
        key = self.workspace_key()
        with self.environment():
            return body(routes.show_conclusion(key, id))

    def test_shows_a_conclusion_with_its_premises_and_the_messages_they_cite(
        self,
    ) -> None:
        found = self.detail()
        self.assertEqual(
            found["conclusion"],
            {
                "id": "d",
                "content": "Sam likes\nhills.",
                "level": "deductive",
                "observer": "hermes",
                "observed": "sam",
                "sessionId": None,
                "createdAt": "2026-12-05T01:50:40Z",
                "timesDerived": 2,
            },
        )
        self.assertEqual(
            found["premises"],
            [
                {"id": "e1", "content": "Sam walks.", "level": "explicit"},
                {"id": "e2", "content": "Sam climbs.", "level": "explicit"},
            ],
        )
        self.assertEqual(
            found["messages"],
            [
                {
                    "id": "m1",
                    "peer": "sam",
                    "content": "I walked\nup.",
                    "sessionId": "lisbon",
                    "createdAt": "2026-10-03T19:12:00Z",
                },
                {
                    "id": "m2",
                    "peer": "hermes",
                    "content": "Alfama is steep.",
                    "sessionId": "lisbon",
                    "createdAt": "2026-10-03T19:12:00Z",
                },
            ],
        )

    def test_shows_the_messages_an_explicit_conclusion_cites(self) -> None:
        found = self.detail("e1")
        self.assertEqual(found["premises"], [])
        ids = [m["id"] for m in cast("list[dict[str, object]]", found["messages"])]
        self.assertEqual(ids, ["m1", "m2"])

    def test_sends_premises_and_cited_messages_concurrently(self) -> None:
        # A conclusion with premises and messages of its own: each of those calls answers only
        # once all of them have arrived, which sequential calls never do
        self.honcho.answers[("GET", f"{WORKSPACE}/conclusions/d")] = conclusion(
            "d", "deductive", "Sam likes hills.", "lisbon", ["e1", "e2"], ["m1"]
        )
        together_calls = [
            f"{WORKSPACE}/conclusions/e1",
            f"{WORKSPACE}/conclusions/e2",
            f"{LISBON}/m1",
        ]
        arrived = threading.Barrier(len(together_calls), timeout=2)
        for path in together_calls:
            answer = self.honcho.answers[("GET", path)]

            def together(request: Request, answer: Answer = answer) -> Reply:
                _ = arrived.wait()
                return answer if isinstance(answer, tuple) else answer(request)

            self.honcho.answers[("GET", path)] = together
        self.assertEqual(len(cast("list[object]", self.detail()["premises"])), 2)

    def test_shows_a_missing_premise_or_message_as_unavailable(self) -> None:
        del self.honcho.answers[("GET", f"{WORKSPACE}/conclusions/e2")]
        del self.honcho.answers[("GET", f"{LISBON}/m1")]
        found = self.detail()
        self.assertEqual(
            found["premises"],
            [
                {"id": "e1", "content": "Sam walks.", "level": "explicit"},
                {"id": "e2", "content": None, "level": None},
            ],
        )
        messages = cast("list[dict[str, object]]", found["messages"])
        self.assertEqual(
            [(m["id"], m["content"]) for m in messages],
            [("m1", None), ("m2", "Alfama is steep.")],
        )
        self.assertEqual(messages[0]["sessionId"], "lisbon")

    def test_refuses_a_conclusion_honcho_does_not_have(self) -> None:
        key = self.workspace_key()
        refusal = self.refused(lambda: routes.show_conclusion(key, "gone"))
        self.assertEqual(refusal.status_code, 404)

    def test_still_fails_when_honcho_fails_otherwise(self) -> None:
        self.honcho.answers[("GET", f"{WORKSPACE}/conclusions/e1")] = (500, {})
        key = self.workspace_key()
        refusal = self.refused(lambda: routes.show_conclusion(key, "d"))
        self.assertEqual(refusal.status_code, 502)


if __name__ == "__main__":
    _ = unittest.main()
