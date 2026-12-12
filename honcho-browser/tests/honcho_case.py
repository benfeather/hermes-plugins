"""The base of the tests that run the backend against a fake Honcho."""

from contextlib import AbstractContextManager
from pathlib import Path
from typing import ClassVar, override
from unittest import TestCase, mock

from fake_honcho import FakeHoncho
from hermes_home import hermes_environment, temporary_home, write_profile
from honcho_answers import answer_shared_workspace
from honcho_browser import titles


class HonchoCase(TestCase):
    """A fake Honcho, and a Hermes home whose two profiles share its `shared` workspace."""

    honcho: ClassVar[FakeHoncho]
    home: Path = Path()
    chats: dict[Path, dict[str, str]]

    def __init__(self, methodName: str = "runTest") -> None:
        super().__init__(methodName)
        self.chats = {}

    @override
    @classmethod
    def setUpClass(cls) -> None:
        cls.honcho = FakeHoncho()

    @override
    @classmethod
    def tearDownClass(cls) -> None:
        cls.honcho.close()

    @override
    def setUp(self) -> None:
        self.honcho.reset()
        self.home = self.enterContext(temporary_home())
        self.chats = {}
        _ = self.enterContext(
            mock.patch.object(titles, "profile_titles", self.profile_chats)
        )
        self.profile(None, "hermes", {"peerName": "sam"})
        self.profile("coder", "hermes_coder", {"apiKey": "secret-key"})
        answer_shared_workspace(self.honcho)

    def profile_chats(self, home: Path) -> dict[str, str]:
        return self.chats.get(home, {})

    def profile(self, name: str | None, host: str, block: dict[str, str]) -> None:
        config = {"baseUrl": f"{self.honcho.url}/v3", "workspace": "shared"} | block
        write_profile(self.home, name, host, config)

    def environment(self) -> AbstractContextManager[None]:
        return hermes_environment(self.home)
