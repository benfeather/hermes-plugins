import json
import threading
from collections.abc import Callable
from dataclasses import dataclass
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import final, override
from urllib.parse import parse_qs, urlsplit


@dataclass(frozen=True)
class Request:
    """One request the fake received, as Honcho would see it."""

    method: str
    path: str
    query: dict[str, str]
    body: object
    authorization: str | None


# A status and JSON body
Reply = tuple[int, object]
# A canned answer: a reply, or a function of the request that gives one
Answer = Reply | Callable[[Request], Reply]


@final
class _Server(ThreadingHTTPServer):
    # Room for every connection the backend opens at once: past the default of 5, a connection
    # waits a second for the kernel to retry it
    request_queue_size = 64


@final
class FakeHoncho:
    """A Honcho server on a local port that answers canned `/v3` responses and records every request.

    `answers` maps a method and path to an `Answer`; anything else answers 404.
    """

    def __init__(self) -> None:
        self.requests: list[Request] = []
        self.answers: dict[tuple[str, str], Answer] = {}
        fake = self

        @final
        class Handler(BaseHTTPRequestHandler):
            def answer(self) -> None:
                url = urlsplit(self.path)
                length = int(self.headers.get("Content-Length") or 0)
                raw = self.rfile.read(length) if length else b""
                request = Request(
                    method=self.command,
                    path=url.path,
                    query={
                        k: v[0]
                        for k, v in parse_qs(url.query, keep_blank_values=True).items()
                    },
                    body=json.loads(raw) if raw else None,
                    authorization=self.headers.get("Authorization"),
                )
                fake.requests.append(request)
                answer = fake.answers.get(
                    (self.command, url.path), (404, {"detail": "Not found"})
                )
                status, body = answer if isinstance(answer, tuple) else answer(request)
                payload = json.dumps(body).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                _ = self.wfile.write(payload)

            do_GET = do_POST = do_PUT = do_DELETE = answer

            @override
            def log_message(self, format: str, *args: object) -> None:
                pass

        self.server = _Server(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(
            target=self.server.serve_forever,
            kwargs={"poll_interval": 0.01},
            daemon=True,
        )
        self.thread.start()

    @property
    def url(self) -> str:
        """The fake's base URL, as a honcho.json `baseUrl` names it."""
        host, port = self.server.server_address[:2]
        return f"http://{host!s}:{port}"

    def reset(self) -> None:
        self.requests.clear()
        self.answers.clear()

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()
