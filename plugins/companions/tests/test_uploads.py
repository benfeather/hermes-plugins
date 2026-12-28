import asyncio
import unittest
from traceback import walk_tb

from companions_backend.uploads import bounded, upload_within
from fastapi import HTTPException, Request
from starlette.types import Message

REFUSAL = "Too big."


class Sender:
    """A client that sends a body in chunks of ten bytes, and counts those it was asked for."""

    def __init__(self, chunks: int, declared: int | None = None) -> None:
        self.chunks: int = chunks
        self.sent: int = 0
        headers = [] if declared is None else [(b"content-length", b"%d" % declared)]
        self.request: Request = Request(
            {"type": "http", "method": "POST", "headers": headers}, self.receive
        )

    async def receive(self) -> Message:
        self.sent += 1
        return {
            "type": "http.request",
            "body": b"0123456789",
            "more_body": self.sent < self.chunks,
        }

    def upload(self, limit: int) -> bytes:
        async def read() -> bytes:
            return await bounded(self.request, limit, REFUSAL).body()

        return asyncio.run(read())


class BoundedTest(unittest.TestCase):
    def test_passes_a_body_up_to_the_limit(self) -> None:
        self.assertEqual(len(Sender(chunks=3, declared=30).upload(limit=30)), 30)

    def test_refuses_a_body_that_declares_itself_too_long_without_reading_it(
        self,
    ) -> None:
        sender = Sender(chunks=4, declared=40)
        with self.assertRaises(HTTPException) as raised:
            _ = sender.upload(limit=30)
        self.assertEqual((raised.exception.status_code, sender.sent), (413, 0))

    def test_stops_reading_a_body_that_did_not_say_how_long_it_is(self) -> None:
        sender = Sender(chunks=100)
        with self.assertRaises(HTTPException) as raised:
            _ = sender.upload(limit=30)
        self.assertEqual((raised.exception.status_code, sender.sent), (413, 4))

    def test_every_refusal_is_as_short_as_the_first(self) -> None:
        upload = upload_within(0, "An avatar")

        async def refused() -> int:
            # assertRaises would clear the traceback
            try:
                _ = await anext(upload(Sender(chunks=1, declared=9999).request))
            except HTTPException as refusal:
                self.assertIn("0 MB at most", refusal.detail)
                return len(list(walk_tb(refusal.__traceback__)))
            self.fail("The upload was not refused.")

        frames = [asyncio.run(refused()) for _ in range(3)]
        self.assertEqual(len(set(frames)), 1, frames)
