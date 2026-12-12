"""A peer's profile, as `/profile` shows it: the peer's own card and its representation, with
Honcho's two calls for them sent concurrently.

Hermes peers observe only themselves, so the card is the peer's own. The representation is read
without a `search_query`, which would cost Honcho an embedding call.
"""

from concurrent.futures import ThreadPoolExecutor
from typing import cast

from fastapi import HTTPException

from .config import Workspace
from .honcho import MALFORMED, find, post, segment


def _card(workspace: Workspace, peer: str) -> list[str]:
    """The peer's card facts, each once, none when Honcho has no card or no such peer."""
    found = find(workspace, f"/peers/{segment(peer)}/card") or {}
    facts = found.get("peer_card")
    if facts is None:
        return []
    if not isinstance(facts, list):
        raise HTTPException(502, MALFORMED)
    found_facts = (
        fact for fact in cast("list[object]", facts) if isinstance(fact, str)
    )
    return list(dict.fromkeys(found_facts))


def _representation(workspace: Workspace, peer: str) -> str:
    """The peer's rendered representation, empty when Honcho has none yet."""
    found = post(workspace, f"/peers/{segment(peer)}/representation", {})
    text = found.get("representation")
    if text is None:
        return ""
    if not isinstance(text, str):
        raise HTTPException(502, MALFORMED)
    return text


def profile(workspace: Workspace, peer: str) -> dict[str, object]:
    """The peer's card facts and representation text, each empty when Honcho has none yet."""
    with ThreadPoolExecutor(2) as pool:
        card = pool.submit(_card, workspace, peer)
        representation = pool.submit(_representation, workspace, peer)
        return {"card": card.result(), "representation": representation.result()}
