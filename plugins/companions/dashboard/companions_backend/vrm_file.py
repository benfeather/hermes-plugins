"""Reads what a VRM file says about itself, refusing one the stage could not show."""

import os
import struct
from collections.abc import Mapping
from typing import BinaryIO, cast

from pydantic import BaseModel, Field, ValidationError

from .uploads import RefusedFileError

GLB_HEADER = struct.Struct("<4sII")
CHUNK_HEADER = struct.Struct("<I4s")
# The versions of VRM 1.0 that the stage's loader reads
SPEC_VERSIONS = frozenset({"1.0", "1.0-beta"})
# VRM requires these of every humanoid, and the stage's loader refuses a model without one
REQUIRED_BONES = frozenset(
    {"hips", "spine", "head"}
    | {
        side + bone
        for side in ("left", "right")
        for bone in (
            *("UpperLeg", "LowerLeg", "Foot"),
            *("UpperArm", "LowerArm", "Hand"),
        )
    }
)


class AvatarDetails(BaseModel):
    """What a VRM file says of its model. The licence holds its `meta` block's own keys and values."""

    name: str
    authors: list[str]
    licence: dict[str, str | bool]


class _Bone(BaseModel):
    node: int | None = None


class _Bone0(_Bone):
    bone: str | None = None


class _Humanoid0(BaseModel):
    human_bones: list[_Bone0] = Field(default=[], alias="humanBones")


class _Humanoid1(BaseModel):
    human_bones: dict[str, _Bone] = Field(default={}, alias="humanBones")


class _Meta0(BaseModel, extra="allow"):
    title: str | None = None
    author: str | None = None


class _Meta1(BaseModel, extra="allow"):
    name: str | None = None
    authors: list[str] = []


class _Vrm0(BaseModel):
    humanoid: _Humanoid0 = _Humanoid0()
    meta: _Meta0 = _Meta0()

    def bones(self) -> set[str]:
        # An unset bone is written as node -1
        return {
            bone.bone
            for bone in self.humanoid.human_bones
            if bone.bone is not None and bone.node is not None and bone.node >= 0
        }

    def details(self) -> AvatarDetails:
        return AvatarDetails(
            name=self.meta.title or "",
            authors=[self.meta.author] if self.meta.author else [],
            licence=_licence(self.meta.model_extra),
        )


class _Vrm1(BaseModel):
    spec_version: str = Field(alias="specVersion")
    humanoid: _Humanoid1 = _Humanoid1()
    meta: _Meta1 = _Meta1()

    def bones(self) -> set[str]:
        bones = self.humanoid.human_bones
        return {name for name, bone in bones.items() if bone.node is not None}

    def details(self) -> AvatarDetails:
        return AvatarDetails(
            name=self.meta.name or "",
            authors=self.meta.authors,
            licence=_licence(self.meta.model_extra),
        )


class _Extensions(BaseModel):
    vrm0: _Vrm0 | None = Field(default=None, alias="VRM")
    vrm1: _Vrm1 | None = Field(default=None, alias="VRMC_vrm")


class _Gltf(BaseModel):
    extensions: _Extensions = _Extensions()


def _licence(meta: Mapping[str, object] | None) -> dict[str, str | bool]:
    return {
        key: value
        for key, value in (meta or {}).items()
        if isinstance(value, str | bool) and value != ""
    }


def _json_chunk(file: BinaryIO) -> bytes:
    """The JSON chunk of a GLB file, which comes first in it."""
    size = file.seek(0, os.SEEK_END)
    _ = file.seek(0)
    header = file.read(GLB_HEADER.size)
    if not header.startswith(b"glTF"):
        raise RefusedFileError("This file is not a VRM: it is not a 3D model at all.")
    head = file.read(CHUNK_HEADER.size)
    if len(head) < CHUNK_HEADER.size:
        raise RefusedFileError("This file is incomplete.")
    total = cast("int", GLB_HEADER.unpack(header)[2])
    length, kind = cast("tuple[int, bytes]", CHUNK_HEADER.unpack(head))
    if max(total, file.tell() + length) > size:
        raise RefusedFileError("This file is incomplete.")
    if kind != b"JSON":
        raise RefusedFileError("This file is damaged: it does not describe its model.")
    return file.read(length)


def read_vrm(file: BinaryIO) -> AvatarDetails:
    """What a VRM 0.x or 1.0 file says of its model.

    Raises `RefusedFileError` for any other file, and for a model without a whole humanoid."""
    try:
        extensions = _Gltf.model_validate_json(_json_chunk(file)).extensions
    except ValidationError as error:
        raise RefusedFileError(
            "This file is damaged: its description is not valid."
        ) from error
    # The stage's loader prefers 1.0, too, in a file that has both
    vrm = extensions.vrm1 or extensions.vrm0
    if vrm is None:
        raise RefusedFileError("This 3D model is not a VRM: it has no VRM data.")
    if isinstance(vrm, _Vrm1) and vrm.spec_version not in SPEC_VERSIONS:
        raise RefusedFileError(
            f"This is a VRM {vrm.spec_version}. Only VRM 0.x and 1.0 work."
        )
    missing = REQUIRED_BONES - vrm.bones()
    if missing == REQUIRED_BONES:
        raise RefusedFileError("This VRM has no humanoid.")
    if missing:
        raise RefusedFileError(
            f"This VRM's humanoid is not whole. It lacks: {', '.join(sorted(missing))}."
        )
    return vrm.details()
