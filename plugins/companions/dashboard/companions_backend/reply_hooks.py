"""Keeps the markers of a companion's replies out of what Hermes stores, and puts them back in what
the model is sent, in the companions' sessions alone. The page reads them from the stream, which no hook
changes.

A turn's last text goes through `transform_llm_output`. Text beside a tool call never does, so the
model's response is changed before Hermes stores it. A reply that is interrupted passes neither."""

import logging
from collections.abc import Callable, Mapping, Sequence
from typing import Protocol, cast

from .kept_replies import Reply, forget_replies, keep_replies, kept_replies
from .marked_history import SIGNED_TYPES, TEXT_TYPES, with_markers
from .markers import without_markers
from .sessions import is_companion_session

_log = logging.getLogger(__name__)


class _Block(Protocol):
    type: str
    text: str
    content: object


class _Message(Protocol):
    content: object
    tool_calls: object


class _Choice(Protocol):
    message: _Message


def _strip_texts(blocks: Sequence[_Block]) -> list[Reply]:
    """Strip each text after the last signed reasoning, whose signature covers what comes before it."""
    replies: list[Reply] = []
    for block in reversed(blocks):
        if block.type in SIGNED_TYPES:
            break
        if block.type in TEXT_TYPES:
            replies.append(Reply(without_markers(block.text), block.text))
            block.text = replies[-1].stored
    return replies[::-1]


def _strip_response(response: object) -> list[Reply]:
    """Strip the text beside the tool calls of a response, in the form of any of the model APIs."""
    replies: list[Reply] = []
    for choice in cast("Sequence[_Choice]", getattr(response, "choices", None) or ()):
        message = choice.message
        if getattr(message, "tool_calls", None) and isinstance(message.content, str):
            replies.append(Reply(without_markers(message.content), message.content))
            message.content = replies[-1].stored
    blocks = getattr(response, "content", None)
    if isinstance(blocks, list):
        texts = _strip_blocks(cast("list[_Block]", blocks), "tool_use")
        replies += texts
        if len(texts) > 1:
            # Hermes stores them as one text, unless signed reasoning keeps them apart
            stored, written = zip(*texts, strict=True)
            replies.append(Reply("\n".join(stored), "\n".join(written)))
    items = getattr(response, "output", None)
    if isinstance(items, list):
        replies += _strip_blocks(cast("list[_Block]", items), "function_call")
    return replies


def _strip_blocks(blocks: Sequence[_Block], tool_call: str) -> list[Reply]:
    if not any(block.type == tool_call for block in blocks):
        return []
    replies = _strip_texts(blocks)
    for block in blocks:
        if block.type == "message" and isinstance(block.content, list):
            replies += _strip_texts(cast("list[_Block]", block.content))
    return replies


def _keep(session_id: str, replies: Sequence[Reply]) -> None:
    """Keep the replies, or go on without: the turn matters more than its markers."""
    try:
        keep_replies(session_id, replies)
    except Exception as error:  # noqa: BLE001 -- whatever fails, the reply is still stored
        _log.warning("A reply's markers were not kept: %s", type(error).__name__)


def _with_markers(
    request: Mapping[str, object], session_id: str
) -> Mapping[str, object]:
    """The request with the markers of earlier replies. Hermes would skip a middleware that raises here,
    and store the response with its markers."""
    try:
        return with_markers(request, kept_replies(session_id))
    except Exception as error:  # noqa: BLE001 -- whatever fails, the model is still called
        _log.warning("Earlier markers were not sent: %s", type(error).__name__)
        return request


def forget_deleted(
    session_id: str, reason: str, deleted_ids: Sequence[str] = ()
) -> None:
    """Delete what was kept of the sessions that Hermes deleted. An archived session can come back, so
    it keeps its replies."""
    if reason != "archive":
        forget_replies([session_id, *deleted_ids])


def strip_final_reply(response_text: str, session_id: str) -> str | None:
    """The turn's last text as Hermes is to store it, or None to leave it as it is."""
    if not is_companion_session(session_id):
        return None
    stripped = without_markers(response_text)
    _keep(session_id, [Reply(stripped, response_text)])
    return None if stripped == response_text else stripped


def call_model(
    request: Mapping[str, object],
    next_call: Callable[[Mapping[str, object]], object],
    session_id: str,
) -> object:
    """Call the model with the markers of a companion's earlier replies, and take them out of what it
    says beside its tool calls. Any other session's call passes through as it is."""
    if not is_companion_session(session_id):
        return next_call(request)
    response = next_call(_with_markers(request, session_id))
    _keep(session_id, _strip_response(response))
    return response
