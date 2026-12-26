"""Tells an image that every browser shows by its first bytes."""

from typing import BinaryIO

from .uploads import RefusedFileError


def image_type(file: BinaryIO) -> str:
    """The media type of a PNG, JPEG or WebP file. Raises `RefusedFileError` for any other file."""
    _ = file.seek(0)
    start = file.read(12)
    if start.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if start.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if start.startswith(b"RIFF") and start.endswith(b"WEBP"):
        return "image/webp"
    raise RefusedFileError("This file is not a PNG, JPEG or WebP image.")
