"""Loads libopus before Hermes' Discord adapter looks for it.

The adapter asks `ctypes.util.find_library`, which finds nothing where there is no `ldconfig`
cache, compiler or linker, as in a NixOS service. It skips its own search once a codec is loaded.
"""

import ctypes.util
import logging
from collections.abc import Iterator
from pathlib import Path

import discord.opus

logger = logging.getLogger(__name__)

# Written by this repo's Nix package: the library's path in the store
PACKAGED_PATH = Path(__file__).with_name("libopus-path")


def _candidates() -> Iterator[str]:
    if PACKAGED_PATH.is_file():
        yield PACKAGED_PATH.read_text().strip()
    if found := ctypes.util.find_library("opus"):
        yield found
    # The dynamic loader's own search, which needs no tools
    yield "libopus.so.0"


def register(_ctx: object) -> None:
    if discord.opus.is_loaded():
        return
    for candidate in _candidates():
        try:
            discord.opus.load_opus(candidate)
        except OSError:
            continue
        return
    logger.warning("libopus did not load from any known path")
