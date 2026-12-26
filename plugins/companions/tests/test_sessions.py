import unittest
from pathlib import Path
from typing import override

from companions_backend.routes import (
    CurrentSession,
    read_current_session,
    router,
    write_current_session,
)
from fastapi.routing import APIRoute
from hermes_modules import HermesHomes, hermes_homes


def write(profile: str, session_id: str | None) -> None:
    _ = write_current_session(profile, CurrentSession(session_id=session_id))


def read(profile: str) -> str | None:
    return read_current_session(profile).session_id


class CurrentSessionTest(unittest.TestCase):
    homes: HermesHomes = HermesHomes(Path())

    @override
    def setUp(self) -> None:
        self.homes = self.enterContext(hermes_homes())

    def test_a_profile_starts_with_none(self) -> None:
        self.assertIsNone(read("default"))

    def test_each_profile_has_its_own_and_the_latest_one_wins(self) -> None:
        write("default", "first")
        write("coder", "of coder")
        write("default", "second")
        self.assertEqual(read("default"), "second")
        self.assertEqual(read("coder"), "of coder")

    def test_a_new_conversation_leaves_the_profile_without_one(self) -> None:
        write("default", "first")
        write("coder", "of coder")
        write("default", None)
        self.assertIsNone(read("default"))
        self.assertEqual(read("coder"), "of coder")

    def test_it_is_the_same_whichever_profile_hermes_runs_as(self) -> None:
        write("coder", "of coder")
        self.homes.home = self.homes.root
        self.assertEqual(read("coder"), "of coder")


class RoutesTest(unittest.TestCase):
    def test_no_route_takes_the_name_hermes_reads_its_own_profile_from(self) -> None:
        for route in router.routes:
            if isinstance(route, APIRoute):
                params = [*route.dependant.path_params, *route.dependant.query_params]
                with self.subTest(route=route.path):
                    self.assertNotIn("profile", [param.name for param in params])
