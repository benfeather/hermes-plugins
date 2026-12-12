"""The base of the route tests: the fake Honcho, and calls of the routes as the page makes them."""

from collections.abc import Callable
from typing import cast

from fastapi import HTTPException
from honcho_browser import session_routes, workspace_routes
from honcho_browser.sessions import SessionsQuery
from honcho_case import HonchoCase
from route_helpers import body


class RoutesCase(HonchoCase):
    """A fake Honcho's `shared` workspace, and calls of the routes in its Hermes home."""

    def workspace_key(self) -> str:
        with self.environment():
            [workspace] = cast(
                "list[dict[str, str]]",
                body(workspace_routes.list_workspaces())["workspaces"],
            )
        return workspace["key"]

    def refused(self, call: Callable[[], object]) -> HTTPException:
        with self.environment(), self.assertRaises(HTTPException) as raised:
            _ = call()
        return raised.exception

    def sessions(self, query: SessionsQuery) -> dict[str, object]:
        key = self.workspace_key()
        with self.environment():
            return body(
                session_routes.list_sessions(
                    query.model_copy(update={"workspace": key})
                )
            )
