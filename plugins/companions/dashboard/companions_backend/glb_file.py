"""Reads the JSON chunk of a GLB file, which a VRM model and a VRM animation both are."""

import os
import struct
from typing import BinaryIO, cast

from .uploads import RefusedFileError

GLB_HEADER = struct.Struct("<4sII")
CHUNK_HEADER = struct.Struct("<I4s")


def json_chunk(file: BinaryIO, not_a_glb: str) -> bytes:
    """The JSON chunk of a GLB file, which comes first in it.

    Raises `RefusedFileError`: with `not_a_glb` for a file that is no GLB, and with its own words for
    one that is cut short or does not start with its description."""
    size = file.seek(0, os.SEEK_END)
    _ = file.seek(0)
    header = file.read(GLB_HEADER.size)
    if not header.startswith(b"glTF"):
        raise RefusedFileError(not_a_glb)
    head = file.read(CHUNK_HEADER.size)
    if len(header) < GLB_HEADER.size or len(head) < CHUNK_HEADER.size:
        raise RefusedFileError("This file is incomplete.")
    total = cast("int", GLB_HEADER.unpack(header)[2])
    length, kind = cast("tuple[int, bytes]", CHUNK_HEADER.unpack(head))
    if max(total, file.tell() + length) > size:
        raise RefusedFileError("This file is incomplete.")
    if kind != b"JSON":
        raise RefusedFileError(
            "This file is damaged: it does not describe what is in it."
        )
    return file.read(length)
