import copy
import unittest
from collections.abc import Callable, Mapping
from types import SimpleNamespace
from typing import cast, override
from unittest import mock

from companions_backend import storage
from companions_backend.kept_replies import kept_replies
from companions_backend.prompt_section import companion_section
from companions_backend.reply_hooks import call_model, forget_deleted, strip_final_reply
from companions_backend.routes import CurrentSession, write_current_session
from hermes_modules import hermes_homes

MARKED = "[face:happy] It works. [face:sad] Then it broke."
CLEAN = "It works. Then it broke."
NODDED = "[gesture:nod] It works. Then it broke."

type Request = dict[str, object]
type Message = dict[str, object]


def start_companion(session_id: str) -> None:
    _ = write_current_session("coder", CurrentSession(session_id=session_id))
    _ = companion_section(
        {"session_id": session_id, "conversation_id": session_id, "platform": "tui"}
    )


def store_final(text: str, session_id: str = "companion") -> str:
    """End a turn with that reply, and give it as Hermes stores it."""
    return strip_final_reply(text, session_id) or text


def sent(request: Request, session_id: str = "companion") -> object:
    """What the model receives when Hermes makes that request."""
    received: list[object] = []

    def model(forwarded: Mapping[str, object]) -> object:
        received.append(forwarded)
        return SimpleNamespace()

    _ = call_model(request, model, session_id)
    return received[0]


def answered(response: object, session_id: str = "companion") -> None:
    def model(_: Mapping[str, object]) -> object:
        return response

    _ = call_model({}, model, session_id)


def user(text: str) -> Message:
    return {"role": "user", "content": text}


def assistant(content: object) -> Message:
    return {"role": "assistant", "content": content}


def chat(*messages: Message) -> Request:
    return {"model": "any", "messages": [user("Hi."), *messages]}


def written(text: str, *others: SimpleNamespace, type: str = "text") -> SimpleNamespace:
    return SimpleNamespace(
        content=[SimpleNamespace(type=type, text=text, content=None), *others]
    )


def stored_text(response: SimpleNamespace) -> object:
    """The first text of a response after the middleware."""
    return cast("object", cast("list[SimpleNamespace]", response.content)[0].text)


def a_block(type: str) -> SimpleNamespace:
    return SimpleNamespace(type=type, text="", content=None)


class MarkedHistoryTest(unittest.TestCase):
    @override
    def setUp(self) -> None:
        _ = self.enterContext(hermes_homes())
        start_companion("companion")

    def test_each_model_api_gets_a_final_reply_as_the_model_wrote_it(self) -> None:
        self.assertEqual(store_final(MARKED), CLEAN)
        shapes: dict[str, Callable[[str], Request]] = {
            "chat completions": lambda text: chat(assistant(text), user("And?")),
            "chat completions, with a cache mark": lambda text: chat(
                assistant([{"type": "text", "text": text, "cache_control": "1h"}])
            ),
            "Anthropic": lambda text: chat(
                assistant(
                    [
                        {"type": "thinking", "thinking": "Hm.", "signature": "s"},
                        {"type": "text", "text": text},
                    ]
                )
            ),
            "Responses, as a message": lambda text: {
                "input": [user("Hi."), assistant(text)]
            },
            "Responses, as an output item": lambda text: {
                "input": [
                    {"type": "reasoning", "encrypted_content": "e"},
                    {"type": "message"}
                    | assistant([{"type": "output_text", "text": text}]),
                ]
            },
        }
        for name, shape in shapes.items():
            with self.subTest(name):
                self.assertEqual(sent(shape(CLEAN)), shape(MARKED))

    def test_text_beside_a_tool_call_is_restored_in_a_chat_completion(self) -> None:
        call = {"tool_calls": [{"id": "1"}]}
        message = SimpleNamespace(content=f"{MARKED}\n", tool_calls=[object()])
        answered(SimpleNamespace(choices=[SimpleNamespace(message=message)]))
        self.assertEqual(
            sent(chat(assistant(CLEAN) | call)),
            chat(assistant(f"{MARKED}\n") | call),
        )

    def test_text_beside_a_tool_call_is_restored_in_anthropic_blocks(self) -> None:
        def request(text: str) -> Request:
            blocks = [{"type": "text", "text": text}, {"type": "tool_use", "id": "1"}]
            return chat(assistant(blocks))

        answered(written(MARKED, a_block("tool_use")))
        self.assertEqual(sent(request(CLEAN)), request(MARKED))

    def test_text_beside_a_tool_call_is_restored_in_responses_items(self) -> None:
        def request(text: str) -> Request:
            return {
                "input": [
                    assistant([{"type": "output_text", "text": text}]),
                    {"type": "function_call", "call_id": "1"},
                ]
            }

        said = written(MARKED, type="output_text")
        message = SimpleNamespace(type="message", content=cast("object", said.content))
        answered(SimpleNamespace(output=[message, a_block("function_call")]))
        self.assertEqual(sent(request(CLEAN)), request(MARKED))

    def test_texts_that_hermes_joins_are_restored(self) -> None:
        """It stores the text blocks of an Anthropic reply as one text, a line each."""
        second = SimpleNamespace(type="text", text="[face:sad] Oh.", content=None)
        answered(written(MARKED, second, a_block("tool_use")))
        self.assertEqual(
            sent(chat(assistant(f"{CLEAN}\nOh."))),
            chat(assistant(f"{MARKED}\n[face:sad] Oh.")),
        )

    def test_text_that_signed_reasoning_follows_is_untouched(self) -> None:
        _ = store_final(MARKED)
        blocks = [
            {"type": "text", "text": CLEAN},
            {"type": "thinking", "thinking": "Hm.", "signature": "s"},
        ]
        request = chat(assistant(blocks))
        self.assertIs(sent(request), request)

    def test_a_reply_that_was_changed_is_sent_as_stored(self) -> None:
        _ = store_final(MARKED)
        request = chat(assistant("It works."), user(CLEAN))
        self.assertIs(sent(request), request)

    def test_another_session_is_sent_the_very_request(self) -> None:
        self.assertEqual(store_final(MARKED, "normal"), MARKED)
        _ = store_final(MARKED)
        request = chat(assistant(CLEAN))
        self.assertIs(sent(request, "normal"), request)
        start_companion("other companion")
        self.assertIs(sent(request, "other companion"), request)

    def test_the_request_hermes_holds_is_not_changed(self) -> None:
        _ = store_final(MARKED)
        request = chat(assistant([{"type": "text", "text": CLEAN}]))
        before = copy.deepcopy(request)
        self.assertNotEqual(sent(request), before)
        self.assertEqual(request, before)

    def test_the_same_words_keep_each_replys_own_markers(self) -> None:
        """The history of a request starts with that of the one before, as a prompt cache needs."""
        replies = [MARKED, CLEAN, NODDED]
        for count in range(1, len(replies) + 1):
            _ = store_final(replies[count - 1])
            request = chat(*[assistant(CLEAN)] * count)
            expected = chat(*[assistant(text) for text in replies[:count]])
            with self.subTest(count=count):
                self.assertEqual(sent(request), expected)
                self.assertEqual(sent(request), expected)

    def test_no_marker_is_guessed_once_replies_with_the_same_words_are_gone(
        self,
    ) -> None:
        for text in (MARKED, NODDED):
            _ = store_final(text)
        request = chat(assistant(CLEAN))
        self.assertIs(sent(request), request)

    def test_a_reply_is_restored_after_the_same_one_was_compressed_away(self) -> None:
        for _ in range(2):
            _ = store_final(MARKED)
        self.assertEqual(sent(chat(assistant(CLEAN))), chat(assistant(MARKED)))

    def test_no_marker_is_given_to_a_reply_the_plugin_never_saw(self) -> None:
        _ = store_final(MARKED)
        request = chat(assistant(CLEAN), assistant(CLEAN))
        self.assertIs(sent(request), request)

    def test_a_turn_goes_on_when_the_replies_cannot_be_read_or_kept(self) -> None:
        _ = store_final(MARKED)
        request = chat(assistant(CLEAN))
        said = written(MARKED, a_block("tool_use"))
        with storage.database() as db:
            _ = db.execute("DROP TABLE kept_reply")
        with self.assertLogs("companions_backend", "WARNING") as logs:
            self.assertIs(sent(request), request)
            answered(said)
            self.assertEqual(store_final(MARKED), CLEAN)
        self.assertEqual(stored_text(said), CLEAN)
        self.assertNotIn("It works", "".join(logs.output))

    def test_what_was_kept_goes_with_a_deleted_session_and_stays_with_an_archived_one(
        self,
    ) -> None:
        for session_id in ("gone", "swept", "archived"):
            start_companion(session_id)
            _ = store_final(MARKED, session_id)
        _ = store_final(MARKED)
        forget_deleted("gone", "delete", ["gone", "swept"])
        forget_deleted("archived", "archive")
        kept = {
            one: bool(kept_replies(one))
            for one in ("gone", "swept", "archived", "companion")
        }
        self.assertEqual(
            kept, {"gone": False, "swept": False, "archived": True, "companion": True}
        )

    def test_a_failure_of_the_model_is_hermes_own(self) -> None:
        model = mock.Mock(side_effect=TimeoutError)
        with self.assertRaises(TimeoutError):
            _ = call_model(chat(), model, "companion")
        model.assert_called_once()
