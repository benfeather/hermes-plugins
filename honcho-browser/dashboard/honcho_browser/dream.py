"""One dream run: its detail, as `/dream` shows it, and the text of its conclusions, which a search
of the runs matches."""

from collections.abc import Mapping
from concurrent.futures import ThreadPoolExecutor
from functools import partial

from fastapi import HTTPException

from .conclusion import MAX_CALLS
from .config import Workspace
from .honcho import find, segment
from .indexes import EpochIndexes
from .json_shapes import as_object, as_records

_texts = EpochIndexes[tuple[Workspace, str], str]()


def row(item: Mapping[str, object]) -> dict[str, object]:
    """A run as the sidebar lists it."""
    return {
        "id": item.get("id"),
        "type": item.get("dream_type"),
        "observer": item.get("observer_id"),
        "observed": item.get("observed_id"),
        "status": item.get("status"),
        "startedAt": item.get("started_at"),
        "created": item.get("created_count"),
        "removed": item.get("removed_count"),
    }


def _run(workspace: Workspace, id: str) -> Mapping[str, object]:
    found = find(workspace, f"/dreams/{segment(id)}")
    if found is None:
        raise HTTPException(404, "Honcho has no such dream run.")
    return found


def _created_conclusion(change: Mapping[str, object]) -> Mapping[str, object]:
    return as_object(change.get("conclusion")) or {}


def _text(workspace: Workspace, id: str) -> str:
    run = _run(workspace, id)
    conclusions = [_created_conclusion(c) for c in as_records(run.get("created"))]
    conclusions += as_records(run.get("removed"))
    contents = (c.get("content") for c in conclusions)
    return "\n".join(c for c in contents if isinstance(c, str)).casefold()


def holding(
    workspace: Workspace, epoch: str, rows: list[dict[str, object]], text: str
) -> list[dict[str, object]]:
    """The `rows` of runs whose created or removed conclusions hold `text`, which is case-folded,
    reading each run's detail once per refresh `epoch`."""

    def content(row: dict[str, object]) -> str:
        id = str(row["id"])
        return _texts.get((workspace, id), epoch, partial(_text, workspace, id))

    with ThreadPoolExecutor(MAX_CALLS) as pool:
        contents = list(pool.map(content, rows))
    return [row for row, held in zip(rows, contents, strict=True) if text in held]


def _ref(found: Mapping[str, object]) -> dict[str, object]:
    return {
        "id": found.get("id"),
        "content": found.get("content"),
        "level": found.get("level"),
        "status": found.get("status"),
        "removedInRun": found.get("removed_in_run"),
    }


def detail(workspace: Workspace, id: str) -> dict[str, object]:
    """The run, the conclusions it created with their premises, and the ones it removed."""
    run = _run(workspace, id)
    return {
        "dream": row(run)
        | {"trigger": run.get("trigger_reason"), "finishedAt": run.get("finished_at")},
        "created": [
            {
                "conclusion": _ref(_created_conclusion(change)),
                "premises": [_ref(p) for p in as_records(change.get("sources"))],
            }
            for change in as_records(run.get("created"))
        ],
        "removed": [
            {
                "id": removed.get("id"),
                "content": removed.get("content"),
                "level": removed.get("level"),
                "replacedBy": removed.get("replaced_by"),
            }
            for removed in as_records(run.get("removed"))
        ],
    }
