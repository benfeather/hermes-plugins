"""Stand-ins for the Hermes modules the backend imports, over a temporary Hermes root."""

import sqlite3
import sys
import tempfile
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path
from types import ModuleType
from unittest import mock


class HermesHomes:
    """A Hermes root with one named profile active, as when a session hook of that profile runs."""

    def __init__(self, root: Path) -> None:
        self.root: Path = root
        self.home: Path = root / "profiles" / "coder"

    def override(self, path: Path) -> Path:
        previous, self.home = self.home, path
        return previous

    def reset(self, previous: Path) -> None:
        self.home = previous

    def plugin_db(self, name: str) -> sqlite3.Connection:
        folder = self.home / "plugin-data" / name
        folder.mkdir(parents=True, exist_ok=True)
        return sqlite3.connect(folder / "data.db")


@contextmanager
def hermes_homes() -> Generator[HermesHomes]:
    """Run with Hermes' modules standing in, over a root removed afterwards."""
    with tempfile.TemporaryDirectory() as directory:
        homes = HermesHomes(Path(directory))
        constants = ModuleType("hermes_constants")
        constants.__dict__.update(
            get_default_hermes_root=lambda: homes.root,
            set_hermes_home_override=homes.override,
            reset_hermes_home_override=homes.reset,
        )
        storage = ModuleType("plugins.plugin_storage")
        storage.__dict__.update(plugin_db=homes.plugin_db)
        modules = {
            "hermes_constants": constants,
            "plugins": ModuleType("plugins"),
            "plugins.plugin_storage": storage,
        }
        with mock.patch.dict(sys.modules, modules):
            yield homes
