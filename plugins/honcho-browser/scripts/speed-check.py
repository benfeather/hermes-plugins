#!/usr/bin/env python3
"""Time honcho-browser's list and detail routes through a running Webapp.

Signs in, then calls each list route and the detail of its first item several times, and fails
when the slowest call of a route is over its limit.
"""

import argparse
import json
import os
import sys
import time
from dataclasses import dataclass
from http.cookiejar import CookieJar
from typing import IO, cast
from urllib.parse import urlencode
from urllib.request import HTTPCookieProcessor, OpenerDirector, Request, build_opener

LIST_LIMIT_MS = 300
DETAIL_LIMIT_MS = 200
RUNS = 5
API = "/api/plugins/honcho-browser"
LISTS = (
    ("/sessions", "sessions", "/session"),
    ("/conclusions", "conclusions", "/conclusion"),
    ("/dreams", "dreams", "/dream"),
)


@dataclass(frozen=True)
class Timing:
    """The slowest of a route's timed calls, and the most it may take."""

    route: str
    ms: float
    limit_ms: int

    @property
    def passed(self) -> bool:
        """Whether the route was within its limit."""
        return self.ms <= self.limit_ms


class Webapp:
    """A signed-in session with the Webapp, which calls the plugin's API as the page does."""

    def __init__(self, url: str) -> None:
        self._url: str = url.rstrip("/")
        self._opener: OpenerDirector = build_opener(HTTPCookieProcessor(CookieJar()))

    def sign_in(self, user: str, password: str) -> None:
        """Sign in through the Webapp's password provider, as its login form does."""
        body = {"provider": "basic", "username": user, "password": password}
        request = Request(
            f"{self._url}/auth/password-login",
            data=json.dumps(body).encode(),
            headers={"Content-Type": "application/json"},
        )
        with cast("IO[bytes]", self._opener.open(request)) as response:
            _ = response.read()

    def get(
        self, route: str, params: dict[str, str]
    ) -> tuple[dict[str, object], float]:
        """The JSON object `route` answers for `params`, and how long the call took, in ms."""
        started = time.perf_counter()
        url = f"{self._url}{API}{route}?{urlencode(params)}"
        with cast("IO[bytes]", self._opener.open(url)) as response:
            raw = response.read()
        elapsed = (time.perf_counter() - started) * 1000
        body = cast("object", json.loads(raw))
        if not isinstance(body, dict):
            raise SystemExit(f"speed-check: {route} returned {raw[:200]!r}")
        return cast("dict[str, object]", body), elapsed


def _first(items: object, key: str) -> dict[str, object]:
    if not isinstance(items, list) or not items or not isinstance(items[0], dict):
        raise SystemExit(f"speed-check: no {key} to open on this stack")
    return cast("dict[str, object]", items[0])


def _timed(
    webapp: Webapp, route: str, params: dict[str, str]
) -> tuple[dict[str, object], float]:
    runs = [webapp.get(route, params) for _ in range(RUNS)]
    return runs[0][0], max(ms for _, ms in runs)


def measure(webapp: Webapp) -> list[Timing]:
    """Time each list route, then the detail of its first item, for the first workspace's
    default peer."""
    workspace = _first(webapp.get("/workspaces", {})[0].get("workspaces"), "workspaces")
    key, peer = str(workspace["key"]), str(workspace["defaultPeer"])
    timings: list[Timing] = []
    for list_route, items_key, detail_route in LISTS:
        body, list_ms = _timed(webapp, list_route, {"workspace": key, "peer": peer})
        timings.append(Timing(list_route, list_ms, LIST_LIMIT_MS))
        item = _first(body.get(items_key), items_key)
        _, detail_ms = _timed(
            webapp, detail_route, {"workspace": key, "id": str(item["id"])}
        )
        timings.append(Timing(detail_route, detail_ms, DETAIL_LIMIT_MS))
    return timings


class Args(argparse.Namespace):
    """The command line: the Webapp's URL and the user to sign in as."""

    url: str = f"http://localhost:{os.environ.get('HERMES_PORT', '19120')}"
    user: str = "dev"
    password: str = "dev"


def main() -> int:
    """Run the check, print each route's timing, and exit non-zero when one is over its limit."""
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    _ = parser.add_argument("--url", help=f"the Webapp's URL (default {Args.url})")
    _ = parser.add_argument("--user", help="the sign-in user (default dev)")
    _ = parser.add_argument("--password", help="the sign-in password (default dev)")
    args = parser.parse_args(namespace=Args())
    webapp = Webapp(args.url)
    webapp.sign_in(args.user, args.password)
    timings = measure(webapp)
    for t in timings:
        verdict = "ok" if t.passed else "MISS"
        print(f"{t.route:<13} {t.ms:7.1f} ms  limit {t.limit_ms} ms  {verdict}")
    return 0 if all(t.passed for t in timings) else 1


if __name__ == "__main__":
    sys.exit(main())
