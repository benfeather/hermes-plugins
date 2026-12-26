"""Tells a VRM animation that the stage can play from any other file."""

import os
from typing import BinaryIO, cast

from pydantic import BaseModel, Field, ValidationError

from .uploads import RefusedFileError
from .vrm_file import CHUNK_HEADER, GLB_HEADER

# The versions that the stage's loader reads. It takes a file that names none for 1.0.
SPEC_VERSIONS = frozenset({"1.0", "1.0-draft", None})
EXTENSION = "VRMC_vrm_animation"
NOT_A_CLIP = "This file is not a VRM animation."
# What the stage's loader plays on a bone. It fails on any other.
PLAYABLE_PATHS = frozenset({"rotation", "translation"})


class _Bone(BaseModel):
    node: int | None = None


class _Humanoid(BaseModel):
    human_bones: dict[str, _Bone] = Field(default={}, alias="humanBones")


class _Clip(BaseModel):
    spec_version: str | None = Field(default=None, alias="specVersion")
    humanoid: _Humanoid = _Humanoid()

    def bone_nodes(self) -> set[int]:
        bones = self.humanoid.human_bones.values()
        return {bone.node for bone in bones if bone.node is not None}


class _Extensions(BaseModel):
    clip: _Clip | None = Field(default=None, alias=EXTENSION)


class _Target(BaseModel):
    node: int | None = None
    path: str


class _Channel(BaseModel):
    target: _Target


class _Animation(BaseModel):
    channels: list[_Channel]


class _Gltf(BaseModel):
    extensions_used: list[str] = Field(default=[], alias="extensionsUsed")
    extensions: _Extensions = _Extensions()
    animations: list[_Animation] = []


def _json_chunk(file: BinaryIO) -> bytes:
    """The JSON chunk of a GLB file, which comes first in it."""
    size = file.seek(0, os.SEEK_END)
    _ = file.seek(0)
    head = file.read(GLB_HEADER.size + CHUNK_HEADER.size)
    if not head.startswith(b"glTF"):
        raise RefusedFileError(NOT_A_CLIP)
    if len(head) < GLB_HEADER.size + CHUNK_HEADER.size:
        raise RefusedFileError("This file is incomplete.")
    total = cast("int", GLB_HEADER.unpack_from(head)[2])
    length = cast("int", CHUNK_HEADER.unpack_from(head, GLB_HEADER.size)[0])
    if max(total, len(head) + length) > size:
        raise RefusedFileError("This file is incomplete.")
    return file.read(length)


def check_vrma(file: BinaryIO) -> None:
    """Raise `RefusedFileError` for a file that is not a VRM animation, or that moves no body."""
    try:
        gltf = _Gltf.model_validate_json(_json_chunk(file))
    except ValidationError as error:
        raise RefusedFileError(
            "This file is damaged: its description is not valid."
        ) from error
    clip = gltf.extensions.clip
    if clip is None or EXTENSION not in gltf.extensions_used:
        raise RefusedFileError(NOT_A_CLIP)
    if clip.spec_version not in SPEC_VERSIONS:
        raise RefusedFileError(
            f"This is a VRM animation {clip.spec_version}. Only 1.0 works."
        )
    bones = clip.bone_nodes()
    # The stage plays the first animation of a file
    channels = [channel for each in gltf.animations[:1] for channel in each.channels]
    moves = {each.target.path for each in channels if each.target.node in bones}
    if not moves:
        raise RefusedFileError("This VRM animation moves no bone.")
    if unplayable := moves - PLAYABLE_PATHS:
        raise RefusedFileError(
            f"This VRM animation changes the {min(unplayable)} of a bone, which cannot be played."
        )
