"""The page's own API: the bundled default companion's files."""

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from .defaults import AVATAR, clip_file

router = APIRouter()


def gltf_file(path: str) -> FileResponse:
    # A swapped asset keeps its URL, so the browser asks again instead of trusting its cache
    return FileResponse(
        path, media_type="model/gltf-binary", headers={"Cache-Control": "no-cache"}
    )


@router.get("/defaults/avatar")
def read_default_avatar() -> FileResponse:
    """The default companion's avatar, as a VRM file."""
    return gltf_file(str(AVATAR))


@router.get("/defaults/clips/{name}")
def read_default_clip(name: str) -> FileResponse:
    """One of the default companion's clips, as a `.vrma` file."""
    path = clip_file(name)
    if path is None:
        raise HTTPException(404, "There is no bundled clip of that name.")
    return gltf_file(str(path))
