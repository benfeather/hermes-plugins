"""Tiny made-up files for the upload tests. None holds anything of a real model."""

import json
import struct
from collections.abc import Mapping
from io import BytesIO

SIDED = ("UpperLeg", "LowerLeg", "Foot", "UpperArm", "LowerArm", "Hand")
BONES = [
    *("hips", "spine", "head"),
    *(f"{side}{bone}" for side in ("left", "right") for bone in SIDED),
]
PNG = b"\x89PNG\r\n\x1a\n and then its pixels"


def glb(gltf: object) -> BytesIO:
    """A GLB file of one JSON chunk."""
    chunk = json.dumps(gltf).encode()
    chunk += b" " * (-len(chunk) % 4)
    header = struct.pack("<4sIII4s", b"glTF", 2, 20 + len(chunk), len(chunk), b"JSON")
    return BytesIO(header + chunk)


def vrm1(
    meta: Mapping[str, object] | None = None,
    bones: list[str] = BONES,
    spec_version: str = "1.0",
) -> BytesIO:
    """A VRM 1.0 file with those bones."""
    humanoid = {"humanBones": {bone: {"node": 0} for bone in bones}}
    vrm = {"specVersion": spec_version, "meta": meta or {}, "humanoid": humanoid}
    return glb({"extensions": {"VRMC_vrm": vrm}})


def vrm0(
    meta: Mapping[str, object] | None = None, bones: list[str] = BONES, node: int = 0
) -> BytesIO:
    """A VRM 0.x file with those bones."""
    humanoid = {"humanBones": [{"bone": bone, "node": node} for bone in bones]}
    return glb({"extensions": {"VRM": {"meta": meta or {}, "humanoid": humanoid}}})


def vrma(
    channel: Mapping[str, object] | None = None,
    spec_version: str | None = "1.0",
    animations: int = 1,
    name: str = "",
) -> BytesIO:
    """A VRM animation whose one channel turns the head, or targets what it is given."""
    target = {"node": 0, "path": "rotation"} if channel is None else channel
    humanoid = {"humanBones": {"head": {"node": 0}}}
    clip = {"specVersion": spec_version, "humanoid": humanoid}
    return glb(
        {
            "asset": {"generator": name},
            "extensionsUsed": ["VRMC_vrm_animation"],
            "extensions": {"VRMC_vrm_animation": clip},
            "animations": [{"channels": [{"target": target}]}] * animations,
        }
    )
