"""Refuses a GLB file that would have the stage's loader fetch a part of it from somewhere else."""

import os
from typing import BinaryIO, cast

from pydantic import BaseModel

from .glb_file import CHUNK_HEADER, GLB_HEADER
from .uploads import RefusedFileError


class _Part(BaseModel):
    uri: str | None = None


class _Parts(BaseModel):
    images: list[_Part] = []
    buffers: list[_Part] = []


def _descriptions(file: BinaryIO) -> int:
    """How many JSON chunks a GLB file has."""
    _ = file.seek(0)
    end = cast("int", GLB_HEADER.unpack(file.read(GLB_HEADER.size))[2])
    found = 0
    while (
        file.tell() < end
        and len(head := file.read(CHUNK_HEADER.size)) == CHUNK_HEADER.size
    ):
        length, kind = cast("tuple[int, bytes]", CHUNK_HEADER.unpack(head))
        found += kind == b"JSON"
        _ = file.seek(length, os.SEEK_CUR)
    return found


def refuse_links(file: BinaryIO, description: bytes) -> None:
    """Raise `RefusedFileError` for a GLB file with a part that is not in it, going by its description,
    and a `ValidationError` for a description that is no glTF."""
    # The stage's loader goes by the last one
    if _descriptions(file) > 1:
        raise RefusedFileError(
            "This file is damaged: it has more than one description."
        )
    parts = _Parts.model_validate_json(description)
    for part in (*parts.images, *parts.buffers):
        if part.uri is not None and not part.uri.lower().startswith("data:"):
            raise RefusedFileError(
                "This file needs a file outside itself. Export it with its textures and data inside."
            )
