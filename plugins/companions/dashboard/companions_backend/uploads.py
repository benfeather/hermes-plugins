"""Receives an uploaded file within a size limit, which Hermes does not set."""

from collections.abc import AsyncGenerator, Callable
from typing import BinaryIO, cast

from fastapi import HTTPException, Request
from starlette.datastructures import UploadFile
from starlette.types import Message

MEGABYTE = 1024 * 1024
# What a multipart body adds around its one file: a boundary line at each end, and the file's headers
ENVELOPE = 4096


class RefusedFileError(Exception):
    """An uploaded file that a companion cannot use. Its message is for the user."""


def bounded(request: Request, limit: int, refusal: str) -> Request:
    """The request, whose body raises a 413 with the refusal's words once it passes the limit in bytes.
    One that declares itself longer is refused here, before any of it is read."""
    declared = request.headers.get("content-length", "")
    if declared.isdecimal() and int(declared) > limit:
        raise HTTPException(413, refusal)
    received = 0

    async def receive() -> Message:
        nonlocal received
        message = await request.receive()
        received += len(cast("bytes", message.get("body", b"")))
        if received > limit:
            raise HTTPException(413, refusal)
        return message

    return Request(request.scope, receive)


def upload_within(
    megabytes: int, what: str
) -> Callable[[Request], AsyncGenerator[BinaryIO]]:
    """A dependency that yields the file a request uploads as `file`, and frees it afterwards. FastAPI's
    own `UploadFile` parameter reads the whole body before a route can refuse it."""
    limit = megabytes * MEGABYTE
    refusal = f"{what} can be {megabytes} MB at most."

    async def upload(request: Request) -> AsyncGenerator[BinaryIO]:
        body = bounded(request, limit + ENVELOPE, refusal)
        async with body.form(max_files=1, max_fields=0) as form:
            file = form.get("file")
            if not isinstance(file, UploadFile):
                raise HTTPException(422, "The request holds no file.")
            if (file.size or 0) > limit:
                raise HTTPException(413, refusal)
            yield file.file

    return upload
