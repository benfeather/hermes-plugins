"""A temporary Hermes home with profiles pointing at the fake Honcho, as the backend reads it."""

import json
import os
import tempfile
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path
from unittest import mock


@contextmanager
def temporary_home() -> Generator[Path]:
    """A Hermes home in a directory removed afterwards."""
    with tempfile.TemporaryDirectory() as directory:
        yield Path(directory)


def write_profile(
    home: Path, name: str | None, host: str, block: dict[str, str]
) -> None:
    """Give the default profile (`name` None) or a named one the host block `block`."""
    profile = home if name is None else home / "profiles" / name
    profile.mkdir(parents=True, exist_ok=True)
    _ = (profile / "honcho.json").write_text(json.dumps({"hosts": {host: block}}))


@contextmanager
def hermes_environment(home: Path) -> Generator[None]:
    """Run with `home` as the only thing in the backend's environment."""
    with mock.patch.dict(os.environ, {"HERMES_HOME": str(home)}, clear=True):
        yield
