"""Hermes profiles' Honcho config, read as Hermes' Honcho plugin reads it, as browsable workspaces."""

import hashlib
import json
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import cast

HOST = "hermes"
CLOUD_URL = "https://api.honcho.dev"
DEFAULT_PROFILE = "default"


@dataclass(frozen=True)
class Workspace:
    """One Honcho server and workspace, and the Hermes profiles that point at it.

    `key` is the only part the page sees besides `label` and `default_peer`: the server, its
    credentials and the profiles' homes stay here.
    """

    key: str
    label: str
    name: str
    base_url: str
    api_key: str | None
    default_peer: str | None
    homes: tuple[Path, ...]


@dataclass(frozen=True)
class _Profile:
    name: str
    home: Path
    base_url: str
    workspace: str
    api_key: str | None
    peer: str | None


def _host_key(profile: str, env: Mapping[str, str]) -> str:
    """The profile's host block, named as Hermes' Honcho plugin names it."""
    explicit = env.get("HERMES_HONCHO_HOST", "").strip()
    if explicit:
        return explicit
    if profile == DEFAULT_PROFILE:
        return HOST
    sanitized = "".join(c if c.isalnum() or c in "_-" else "_" for c in profile).strip(
        "_"
    )
    return f"{HOST}_{sanitized or 'profile'}"


def _text(block: Mapping[str, object], key: str) -> str | None:
    value = block.get(key)
    return value.strip() or None if isinstance(value, str) else None


def _object(value: object) -> Mapping[str, object]:
    """`value` if it is a JSON object, else an empty one."""
    return cast("Mapping[str, object]", value) if isinstance(value, dict) else {}


def _host_block(home: Path, host: str) -> Mapping[str, object] | None:
    try:
        file = cast(
            "object", json.loads((home / "honcho.json").read_text(encoding="utf-8-sig"))
        )
    except (OSError, ValueError):
        return None
    block = _object(_object(file).get("hosts")).get(host)
    return cast("Mapping[str, object]", block) if isinstance(block, dict) else None


def _server(block: Mapping[str, object], env: Mapping[str, str]) -> str:
    url = (
        _text(block, "baseUrl")
        or env.get("HONCHO_BASE_URL", "").strip()
        or env.get("HONCHO_URL", "").strip()
        or CLOUD_URL
    )
    return url.rstrip("/").removesuffix("/v3")


def _profile(name: str, home: Path, env: Mapping[str, str]) -> _Profile | None:
    host = _host_key(name, env)
    block = _host_block(home, host)
    if block is None:
        return None
    return _Profile(
        name=name,
        home=home,
        base_url=_server(block, env),
        workspace=_text(block, "workspace") or host,
        api_key=_text(block, "apiKey") or env.get("HONCHO_API_KEY", "").strip() or None,
        peer=_text(block, "peerName"),
    )


def _profile_homes(env: Mapping[str, str]) -> list[tuple[str, Path]]:
    root = Path(env.get("HERMES_HOME") or Path.home() / ".hermes")
    profiles = root / "profiles"
    named = (
        sorted(p for p in profiles.iterdir() if p.is_dir()) if profiles.is_dir() else []
    )
    return [(DEFAULT_PROFILE, root), *((p.name, p) for p in named)]


def _merge(profiles: list[_Profile]) -> Workspace:
    first = profiles[0]
    key = hashlib.sha256(f"{first.base_url}\0{first.workspace}".encode()).hexdigest()[
        :16
    ]
    return Workspace(
        key=key,
        label=", ".join(p.name for p in profiles),
        name=first.workspace,
        base_url=first.base_url,
        api_key=next((p.api_key for p in profiles if p.api_key), None),
        default_peer=next((p.peer for p in profiles if p.peer), None),
        homes=tuple(p.home for p in profiles),
    )


def workspaces(env: Mapping[str, str]) -> list[Workspace]:
    """Every distinct server and workspace a Hermes profile's Honcho config points at.

    Reads the files afresh on each call. The default profile comes first, then the named profiles
    by name; profiles sharing a server and workspace merge into one entry, in that order.
    """
    groups: dict[tuple[str, str], list[_Profile]] = {}
    for name, home in _profile_homes(env):
        profile = _profile(name, home, env)
        if profile is not None:
            groups.setdefault((profile.base_url, profile.workspace), []).append(profile)
    return [_merge(group) for group in groups.values()]
