"""Helpers for calling the backend's routes against the fake Honcho."""

import json
import socket
from collections.abc import Callable
from typing import cast

from fake_honcho import Request
from fastapi.responses import JSONResponse


def paged(
    pages: dict[str, dict[str, object]],
) -> Callable[[Request], tuple[int, object]]:
    return lambda request: (200, pages[request.query.get("cursor", "")])


def body(response: JSONResponse) -> dict[str, object]:
    return cast("dict[str, object]", json.loads(bytes(response.body)))


def closed_port() -> int:
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return cast("tuple[str, int]", probe.getsockname())[1]
