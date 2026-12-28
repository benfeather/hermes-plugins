"""Puts the markers back in the earlier replies that a request to the model carries. Without them the
model copies what it sees of itself, and stops writing any."""

from collections import Counter
from collections.abc import Callable, Mapping, Sequence
from typing import cast

from .kept_replies import KeptReplies, key_of

SIGNED_TYPES = ("thinking", "redacted_thinking")
"""The blocks whose signature covers the text before them, which must not change."""

TEXT_TYPES = ("text", "output_text")

type _Entry = Mapping[str, object]
_NO_ENTRY: _Entry = {}
type _Change = Callable[[str], str]


def _changed_block(block: object, change: _Change) -> object:
    if not isinstance(block, dict):
        return block
    fields = cast("dict[str, object]", block)
    text = fields.get("text")
    if fields.get("type") not in TEXT_TYPES or not isinstance(text, str):
        return fields
    return {**fields, "text": change(text)}


def _is_signed(block: object) -> bool:
    return isinstance(block, dict) and (
        cast("_Entry", block).get("type") in SIGNED_TYPES
    )


def _changed_content(content: object, change: _Change) -> object:
    if isinstance(content, str):
        return change(content)
    if not isinstance(content, list):
        return content
    blocks = cast("list[object]", content)
    free = max((at + 1 for at, one in enumerate(blocks) if _is_signed(one)), default=0)
    return blocks[:free] + [_changed_block(block, change) for block in blocks[free:]]


def _changed_history(history: Sequence[object], change: _Change) -> list[object]:
    """The history with each text of the assistant's changed, in their order. Chat completions and
    Anthropic have them in messages, and Responses in items of the same form."""
    changed: list[object] = []
    for entry in history:
        fields = cast("_Entry", entry) if isinstance(entry, dict) else _NO_ENTRY
        if fields.get("role") == "assistant" and "content" in fields:
            content = _changed_content(fields["content"], change)
            restored: _Entry = {**fields, "content": content}
            changed.append(restored)
        else:
            changed.append(cast("object", entry))
    return changed


def _restoring(kept: KeptReplies, sent: Counter[str]) -> _Change:
    """Finds what the model wrote for one stored text after the other. Among replies with the same
    words, their order tells which is which, as long as none of them is missing."""
    seen: Counter[str] = Counter()

    def restore(text: str) -> str:
        key = key_of(text)
        replies = kept.get(key, ())
        at = seen[key]
        seen[key] += 1
        whole = len(replies) == sent[key]
        alike = len(replies) > sent[key] and len(set(replies)) == 1
        return (replies[at] if whole or alike else None) or text

    return restore


def with_markers(
    request: Mapping[str, object], kept: KeptReplies
) -> Mapping[str, object]:
    """The request with each earlier reply as the model wrote it, or the same object when there is
    nothing to put back. A reply that is not found for certain stays as Hermes stored it."""
    field = "messages" if "messages" in request else "input"
    history = request.get(field)
    if not kept or not isinstance(history, list):
        return request
    entries = cast("list[object]", history)
    sent: Counter[str] = Counter()

    def count(text: str) -> str:
        sent[key_of(text)] += 1
        return text

    _ = _changed_history(entries, count)
    restored = _changed_history(entries, _restoring(kept, sent))
    return request if restored == entries else {**request, field: restored}
