"""Each profile's companion: what the user configured for it, and the files they uploaded."""

from collections.abc import Generator
from contextlib import contextmanager
from typing import Annotated, BinaryIO

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from .companion_files import Kind, files_of, remove_file, store_file, stored_file
from .image_file import image_type
from .uploads import RefusedFileError, upload_within
from .vrm_file import AvatarDetails, read_vrm

router = APIRouter()

AvatarUpload = Annotated[BinaryIO, Depends(upload_within(100, "An avatar"))]
BackdropUpload = Annotated[BinaryIO, Depends(upload_within(20, "A backdrop"))]


class UploadedAvatar(BaseModel):
    """The user's own avatar, at its path under this backend, and what its file says of it."""

    path: str
    details: AvatarDetails


class UploadedBackdrop(BaseModel):
    """The user's own backdrop, at its path under this backend."""

    path: str


class CompanionSettings(BaseModel):
    """What the user configured for a profile's companion. None stands for the default."""

    avatar: UploadedAvatar | None
    backdrop: UploadedBackdrop | None


@contextmanager
def refusals() -> Generator[None]:
    """Answer 422 with the reason for a file that a companion cannot use."""
    try:
        yield
    except RefusedFileError as error:
        raise HTTPException(422, str(error)) from error


# Hermes keeps the name `profile` for its own parameter: see `routes.py`
@router.get("/companions/{companion}")
def read_companion(companion: str) -> CompanionSettings:
    """What the user configured for that profile's companion."""
    files = files_of(companion)
    avatar, backdrop = files.get("avatar"), files.get("backdrop")
    return CompanionSettings(
        avatar=avatar
        and UploadedAvatar(
            path=f"/files/{avatar.name}",
            details=AvatarDetails.model_validate_json(avatar.details),
        ),
        backdrop=backdrop and UploadedBackdrop(path=f"/files/{backdrop.name}"),
    )


@router.post("/companions/{companion}/avatar")
def upload_avatar(companion: str, file: AvatarUpload) -> CompanionSettings:
    """Make an uploaded VRM file the avatar of that profile's companion."""
    with refusals():
        details = read_vrm(file)
    store_file(
        companion, "avatar", file, "model/gltf-binary", details.model_dump_json()
    )
    return read_companion(companion)


@router.post("/companions/{companion}/backdrop")
def upload_backdrop(companion: str, file: BackdropUpload) -> CompanionSettings:
    """Make an uploaded image the backdrop of that profile's companion."""
    with refusals():
        media_type = image_type(file)
    store_file(companion, "backdrop", file, media_type, "{}")
    return read_companion(companion)


@router.delete("/companions/{companion}/{kind}")
def reset_file(companion: str, kind: Kind) -> CompanionSettings:
    """Return that profile's companion to the default avatar or backdrop, deleting the user's own."""
    remove_file(companion, kind)
    return read_companion(companion)


@router.get("/files/{name}")
def read_file(name: str) -> FileResponse:
    """An uploaded file, by the path a companion gives it."""
    found = stored_file(name)
    if found is None:
        raise HTTPException(404, "There is no uploaded file of that name.")
    path, media_type = found
    # Another upload gets another name, so what a name holds never changes
    return FileResponse(
        path,
        media_type=media_type,
        headers={"Cache-Control": "private, max-age=31536000, immutable"},
    )
