"""The page's own API: the bundled default companion's files, and each profile's current session."""

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from .clip_routes import router as clip_router
from .companion_routes import router as companion_router
from .defaults import AVATAR, clip_file
from .sessions import current_session, set_current_session
from .speech_routes import router as speech_router
from .speech_settings_routes import router as speech_settings_router

# No route may name a parameter `profile`, in its path or its query. Hermes wraps each route in a
# dependency with a parameter of that name, which it runs the call as: for any but the launch profile,
# that is a 404.
router = APIRouter()
router.include_router(companion_router)
router.include_router(speech_router)
router.include_router(speech_settings_router)
router.include_router(clip_router)


class CurrentSession(BaseModel):
    """A profile's current session by its stored ID, or none."""

    session_id: str | None


def gltf_file(path: str) -> FileResponse:
    """A bundled VRM or `.vrma` file, which a browser asks for again each time, since an update of the
    plugin can change it."""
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


@router.get("/current-sessions/{companion}")
def read_current_session(companion: str) -> CurrentSession:
    """The session the companion of that profile resumes."""
    return CurrentSession(session_id=current_session(companion))


@router.put("/current-sessions/{companion}")
def write_current_session(companion: str, current: CurrentSession) -> CurrentSession:
    """Set the session the companion of that profile resumes, or none for a new conversation."""
    set_current_session(companion, current.session_id)
    return current
