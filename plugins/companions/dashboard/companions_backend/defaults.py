"""The default companion's bundled files. Each has its licence notice beside it, and replacing
`avatar.vrm` and its notice changes the default avatar."""

from pathlib import Path

DEFAULTS = Path(__file__).parent.parent / "defaults"
AVATAR = DEFAULTS / "avatar.vrm"


def clip_file(name: str) -> Path | None:
    """The bundled clip of that name, or None. Only listed files match, so no name leaves the folder."""
    clips = {path.stem: path for path in (DEFAULTS / "clips").glob("*.vrma")}
    return clips.get(name)
