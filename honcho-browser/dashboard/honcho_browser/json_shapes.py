"""Narrowing parsed JSON, which arrives typed as `object`, to the shapes the backend reads."""

from collections.abc import Mapping
from typing import cast


def as_object(value: object) -> Mapping[str, object] | None:
    """`value` as a JSON object, or None when it is not one."""
    return cast("Mapping[str, object]", value) if isinstance(value, dict) else None


def as_list(value: object) -> list[object] | None:
    """`value` as a JSON array, or None when it is not one."""
    return cast("list[object]", value) if isinstance(value, list) else None


def as_records(value: object) -> list[Mapping[str, object]]:
    """The objects in `value`, skipping its other items; none when it is not an array."""
    return [
        found for item in as_list(value) or [] if (found := as_object(item)) is not None
    ]
