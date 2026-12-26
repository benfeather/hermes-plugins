"""The clips the user uploaded for each profile's companion, and what each is used for."""

from collections.abc import Generator
from contextlib import contextmanager
from typing import Annotated, BinaryIO

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from .clips import (
    Clip,
    MissingClipError,
    State,
    TakenError,
    clips_of,
    is_gesture_name,
    reassign_clip,
    remove_clip,
    store_clip,
    stored_clip,
)
from .companion_routes import refusals
from .mixamo_file import check_mixamo, is_fbx
from .uploads import upload_within
from .vrma_file import check_vrma

router = APIRouter()

ClipUpload = Annotated[BinaryIO, Depends(upload_within(10, "A clip"))]


class ClipUse(BaseModel):
    """What a clip is for: the state that loops it, or the name of the gesture it is."""

    state: State | None = None
    gesture: str | None = None


class UploadedClip(ClipUse):
    """A clip of the user's, at its path under this backend."""

    id: str
    path: str


@contextmanager
def use_refusals(use: ClipUse) -> Generator[None]:
    """Answer with the reason when a clip cannot have that use."""
    if (use.state is None) == (use.gesture is None):
        raise HTTPException(422, "A clip is either for a state or a gesture.")
    if use.gesture is not None and not is_gesture_name(use.gesture):
        raise HTTPException(
            422,
            "A gesture needs a name of lowercase letters, digits and hyphens alone.",
        )
    try:
        yield
    except TakenError as error:
        raise HTTPException(409, str(error)) from error
    except MissingClipError as error:
        raise HTTPException(404, "That clip is no longer there.") from error


# Hermes keeps the name `profile` for its own parameter: see `routes.py`
@router.get("/clips/{companion}")
def read_clips(companion: str) -> list[UploadedClip]:
    """The user's own clips of that profile's companion."""
    return [
        UploadedClip(
            id=clip.file,
            path=f"/clip-files/{clip.file}",
            state=clip.state,
            gesture=clip.gesture,
        )
        for clip in clips_of(companion)
    ]


@router.post("/clips/{companion}")
def upload_clip(
    companion: str,
    file: ClipUpload,
    state: State | None = None,
    gesture: str | None = None,
) -> list[UploadedClip]:
    """Make an uploaded VRM animation or Mixamo FBX a state's clip, in place of its last one, or a new gesture."""
    with refusals():
        if is_fbx(file):
            check_mixamo(file)
        else:
            check_vrma(file)
    with use_refusals(ClipUse(state=state, gesture=gesture)):
        store_clip(companion, file, state, gesture)
    return read_clips(companion)


@router.put("/clips/{companion}/{clip}")
def change_clip(companion: str, clip: str, use: ClipUse) -> list[UploadedClip]:
    """Give a clip another state, or another name as a gesture."""
    with use_refusals(use):
        reassign_clip(companion, Clip(clip, use.state, use.gesture))
    return read_clips(companion)


@router.delete("/clips/{companion}/{clip}")
def delete_clip(companion: str, clip: str) -> list[UploadedClip]:
    """Delete a clip and its file. Its state returns to the default clip."""
    remove_clip(companion, clip)
    return read_clips(companion)


@router.get("/clip-files/{name}")
def read_clip_file(name: str) -> FileResponse:
    """An uploaded clip, by the path the list gives it."""
    path = stored_clip(name)
    if path is None:
        raise HTTPException(404, "There is no uploaded clip of that name.")
    # Another upload gets another name, so what a name holds never changes
    return FileResponse(
        path,
        media_type="application/octet-stream",
        headers={"Cache-Control": "private, max-age=31536000, immutable"},
    )
