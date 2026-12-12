"""A Hermes profile's `.env` file, read as Hermes writes it."""

from pathlib import Path


def _value(raw: str) -> str:
    value = raw.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
        return value[1:-1]
    return value


def read_env_file(home: Path) -> dict[str, str]:
    """The `KEY=value` pairs in `home/.env`, or none when it is missing or unreadable."""
    try:
        lines = (home / ".env").read_text(encoding="utf-8-sig").splitlines()
    except OSError:
        return {}
    pairs: dict[str, str] = {}
    for line in lines:
        name, equals, raw = line.strip().removeprefix("export ").partition("=")
        if equals and name and not name.startswith("#"):
            pairs[name.strip()] = _value(raw)
    return pairs
