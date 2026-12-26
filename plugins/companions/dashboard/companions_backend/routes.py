"""The page's own API: the bundled default companion's files, and each profile's current session."""

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from .defaults import AVATAR, clip_file
from .sessions import current_session, set_current_session

router = APIRouter()


class CurrentSession(BaseModel):
    """A profile's current session by its stored ID, or none."""

    session_id: str | None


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


@router.get("/current-sessions/{profile}")
def read_current_session(profile: str) -> CurrentSession:
    """The session the profile's companion resumes."""
    return CurrentSession(session_id=current_session(profile))


@router.put("/current-sessions/{profile}")
def write_current_session(profile: str, current: CurrentSession) -> CurrentSession:
    """Set the session the profile's companion resumes, or none for a new conversation."""
    set_current_session(profile, current.session_id)
    return current
