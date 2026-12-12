"""What the backend gathers to search text Honcho cannot search: an index per key, built once and
kept until the page's refresh epoch changes, and the offset pages a search's matches are read in."""

import threading
from collections.abc import Callable, Hashable, Sequence
from concurrent.futures import Future
from datetime import UTC, datetime

from fastapi import HTTPException

from .listing import PAGE_SIZE


class EpochIndexes[K: Hashable, V]:
    """Indexes by key, each built by the first caller to ask in an epoch while the others wait, and
    built again once a caller names another epoch."""

    def __init__(self) -> None:
        self._held: dict[K, tuple[str, Future[V]]] = {}
        self._lock: threading.Lock = threading.Lock()

    def get(self, key: K, epoch: str, build: Callable[[], V]) -> V:
        """The index for `key` in `epoch`, from `build` when the epoch has none yet."""
        with self._lock:
            held = self._held.get(key)
            building = held is None or held[0] != epoch
            if held is None or building:
                held = (epoch, Future[V]())
                self._held[key] = held
        if building:
            self._settle(key, held, build)
        return held[1].result()

    def _settle(
        self, key: K, held: tuple[str, Future[V]], build: Callable[[], V]
    ) -> None:
        """Fill `held` from `build`; when it fails, pass its error to the waiting callers and forget
        `held`, so the next caller builds again."""
        future = held[1]
        try:
            future.set_result(build())
        except BaseException as error:
            future.set_exception(error)
            with self._lock:
                if self._held.get(key) is held:
                    del self._held[key]
            raise


def aware(value: datetime) -> datetime:
    """`value`, read as UTC when it names no time zone."""
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def instant(value: str) -> datetime:
    """An ISO 8601 time, as Honcho gives one, read as UTC when it names no time zone."""
    return aware(datetime.fromisoformat(value))


def page_of[T](matched: Sequence[T], cursor: str | None) -> tuple[list[T], str | None]:
    """The page at `cursor` of a search's matches, and the next page's cursor, if any."""
    if cursor and not cursor.isdigit():
        raise HTTPException(400, "This search has no such page.")
    offset = int(cursor or 0)
    end = offset + PAGE_SIZE
    return list(matched[offset:end]), str(end) if end < len(matched) else None
