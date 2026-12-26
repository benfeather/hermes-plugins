"""Keeps the markers of a companion's replies out of what Hermes stores, in the companions' sessions
alone. The page reads them from the stream, which no hook changes.

A turn's last text goes through `transform_llm_output`. Text beside a tool call never does, so the
model's response is changed before Hermes stores it. A reply that is interrupted passes neither."""

from collections.abc import Callable, Mapping, Sequence
from typing import Protocol, cast

from .markers import without_markers
from .sessions import is_companion_session


class _Block(Protocol):
    type: str
    text: str
    content: object


class _Message(Protocol):
    content: object
    tool_calls: object


class _Choice(Protocol):
    message: _Message


def _strip_texts(blocks: Sequence[_Block]) -> None:
    """Strip each text after the last signed reasoning, whose signature covers what comes before it."""
    for block in reversed(blocks):
        if block.type in ("thinking", "redacted_thinking"):
            return
        if block.type in ("text", "output_text"):
            block.text = without_markers(block.text)


def _strip_response(response: object) -> None:
    """Strip the text beside the tool calls of a response, in the form of any of the model APIs."""
    for choice in cast("Sequence[_Choice]", getattr(response, "choices", None) or ()):
        message = choice.message
        if getattr(message, "tool_calls", None) and isinstance(message.content, str):
            message.content = without_markers(message.content)
    blocks = getattr(response, "content", None)
    if isinstance(blocks, list):
        _strip_blocks(cast("list[_Block]", blocks), "tool_use")
    items = getattr(response, "output", None)
    if isinstance(items, list):
        _strip_blocks(cast("list[_Block]", items), "function_call")


def _strip_blocks(blocks: Sequence[_Block], tool_call: str) -> None:
    if not any(block.type == tool_call for block in blocks):
        return
    _strip_texts(blocks)
    for block in blocks:
        if block.type == "message" and isinstance(block.content, list):
            _strip_texts(cast("list[_Block]", block.content))


def strip_final_reply(response_text: str, session_id: str) -> str | None:
    """The turn's last text as Hermes is to store it, or None to leave it as it is."""
    stripped = without_markers(response_text)
    if stripped == response_text or not is_companion_session(session_id):
        return None
    return stripped


def strip_beside_tool_calls(
    request: Mapping[str, object],
    next_call: Callable[[Mapping[str, object]], object],
    session_id: str,
) -> object:
    """Call the model, and take the markers out of what it says beside its tool calls."""
    response = next_call(request)
    if is_companion_session(session_id):
        _strip_response(response)
    return response
