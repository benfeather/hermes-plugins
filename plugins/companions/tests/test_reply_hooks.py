import json
import unittest
from collections.abc import Callable, Mapping
from pathlib import Path
from types import SimpleNamespace
from typing import cast, override

from companions_backend.markers import without_markers
from companions_backend.prompt_section import companion_section
from companions_backend.reply_hooks import call_model, strip_final_reply
from companions_backend.routes import CurrentSession, write_current_session
from companions_backend.storage import database
from hermes_modules import hermes_homes

FIXTURES = Path(__file__).parent / "fixtures"
MARKED = "[face:happy] It works. [face:sad] Then it broke."
CLEAN = "It works. Then it broke."


def render(session_id: str, conversation_id: str = "", platform: str = "tui") -> None:
    """Have Hermes ask for a session's section, as it does before the session's first reply."""
    _ = companion_section(
        {
            "session_id": session_id,
            "conversation_id": conversation_id or session_id,
            "platform": platform,
        }
    )


def start_companion(session_id: str) -> None:
    _ = write_current_session("coder", CurrentSession(session_id=session_id))
    render(session_id)


def block(type: str, text: str) -> SimpleNamespace:
    return SimpleNamespace(type=type, text=text, content=None)


def said(holder: SimpleNamespace, field: str = "text") -> str:
    return cast("str", getattr(holder, field))


def called(response: object, session_id: str) -> None:
    """Have a model answer with that response, through the middleware."""

    def answer(_: Mapping[str, object]) -> object:
        return response

    assert call_model({}, answer, session_id) is response


class WithoutMarkersTest(unittest.TestCase):
    def test_it_agrees_with_the_page(self) -> None:
        for raw, clean in cast(
            "list[list[str]]", json.loads((FIXTURES / "markers.json").read_text())
        ):
            with self.subTest(raw=raw):
                self.assertEqual(without_markers(raw), clean)


class ReplyHooksTest(unittest.TestCase):
    @override
    def setUp(self) -> None:
        _ = self.enterContext(hermes_homes())
        start_companion("companion")
        render("normal")

    def test_a_companions_final_reply_is_stored_without_markers(self) -> None:
        self.assertEqual(strip_final_reply(MARKED, "companion"), CLEAN)

    def test_gesture_markers_are_not_stored_whatever_they_name(self) -> None:
        marked = "[gesture:nod] Yes. [face:sad] [gesture:no-such-one] It broke."
        self.assertEqual(strip_final_reply(marked, "companion"), "Yes. It broke.")
        self.assertIsNone(strip_final_reply(marked, "normal"))

    def test_a_reply_without_markers_is_left_to_other_plugins(self) -> None:
        self.assertIsNone(strip_final_reply(CLEAN, "companion"))

    def test_a_normal_chats_reply_is_untouched(self) -> None:
        self.assertIsNone(strip_final_reply(MARKED, "normal"))

    def test_a_companion_session_stays_one_after_a_new_conversation(self) -> None:
        start_companion("newer")
        self.assertEqual(strip_final_reply(MARKED, "companion"), CLEAN)

    def test_a_companion_session_stays_one_after_compression(self) -> None:
        render("compressed", "companion")
        self.assertEqual(strip_final_reply(MARKED, "compressed"), CLEAN)

    def test_a_subagents_reply_is_untouched(self) -> None:
        render("child", "companion", "subagent")
        self.assertIsNone(strip_final_reply(MARKED, "child"))

    def test_text_beside_a_tool_call_is_stored_without_markers(self) -> None:
        shapes: list[Callable[[], tuple[object, SimpleNamespace, str]]] = [
            chat_response,
            blocks_response,
            items_response,
        ]
        for shape in shapes:
            for session, expected in (("companion", CLEAN), ("normal", MARKED)):
                response, holder, field = shape()
                called(response, session)
                with self.subTest(shape=shape.__name__, session=session):
                    self.assertEqual(said(holder, field), expected)

    def test_a_normal_chat_does_not_wait_for_another_process_that_writes(self) -> None:
        response, holder, field = chat_response()
        with database():
            called(response, "normal")
            self.assertIsNone(strip_final_reply(MARKED, "normal"))
        self.assertEqual(said(holder, field), MARKED)

    def test_a_response_without_a_tool_call_is_left_to_the_final_reply(self) -> None:
        message = SimpleNamespace(content=MARKED, tool_calls=None)
        called(SimpleNamespace(choices=[SimpleNamespace(message=message)]), "companion")
        self.assertEqual(said(message, "content"), MARKED)

    def test_text_that_signed_reasoning_follows_is_untouched(self) -> None:
        """The model's API refuses a conversation in which it has changed."""
        signed, free = block("text", MARKED), block("text", MARKED)
        thinking, call = block("thinking", ""), block("tool_use", "")
        called(SimpleNamespace(content=[signed, thinking, free, call]), "companion")
        self.assertEqual((said(signed), said(free)), (MARKED, CLEAN))


def chat_response() -> tuple[object, SimpleNamespace, str]:
    message = SimpleNamespace(content=MARKED, tool_calls=[object()])
    return (
        SimpleNamespace(choices=[SimpleNamespace(message=message)]),
        message,
        "content",
    )


def blocks_response() -> tuple[object, SimpleNamespace, str]:
    text = block("text", MARKED)
    return SimpleNamespace(content=[text, block("tool_use", "")]), text, "text"


def items_response() -> tuple[object, SimpleNamespace, str]:
    text = block("output_text", MARKED)
    message = SimpleNamespace(type="message", content=[text])
    return SimpleNamespace(output=[message, block("function_call", "")]), text, "text"
