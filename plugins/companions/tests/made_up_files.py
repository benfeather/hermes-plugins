"""Tiny made-up files for the upload tests. None holds anything of a real model."""

import json
import struct
from collections.abc import Mapping, Sequence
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


# The objects of a Mixamo download that tell it from any other FBX
MIXAMO = (
    ("Model", "mixamorig:Hips"),
    ("AnimationStack", "mixamo.com"),
    ("AnimationCurve", ""),
)


def fbx_node(
    name: bytes, properties: bytes, children: Sequence[bytes], start: int, wide: bool
) -> bytes:
    """A node of a binary FBX file, whose children were made to follow it from `start` on."""
    record = struct.Struct("<QQQB" if wide else "<IIIB")
    inner = b"".join(children) + (bytes(record.size) if children else b"")
    end = start + record.size + len(name) + len(properties) + len(inner)
    head = record.pack(end, 2 if properties else 0, len(properties), len(name))
    return head + name + properties + inner


def fbx(objects: Sequence[tuple[str, str]] = MIXAMO, version: int = 7700) -> BytesIO:
    """A binary FBX file that holds objects of those kinds and names."""
    wide = version >= 7500
    start = 27
    at = start + (25 if wide else 13) + len(b"Objects")
    children: list[bytes] = []
    for number, (kind, title) in enumerate(objects):
        label = f"{title}\0\1{kind}".encode()
        properties = struct.pack("<cqcI", b"L", number, b"S", len(label)) + label
        child = fbx_node(kind.encode(), properties, [], at, wide)
        children.append(child)
        at += len(child)
    whole = fbx_node(b"Objects", b"", children, start, wide)
    header = b"Kaydara FBX Binary  \0\x1a\0" + struct.pack("<I", version)
    return BytesIO(header + whole + bytes(25 + 160))


def ascii_fbx(objects: Sequence[tuple[str, str]] = MIXAMO) -> BytesIO:
    """An FBX file as text that holds objects of those kinds and names."""
    lines = [
        f'\t{kind}: {number}, "{kind}::{title}", "" {{\n\t}}'
        for number, (kind, title) in enumerate(objects)
    ]
    body = "\n".join(["; FBX 7.7.0 project file", "Objects:  {", *lines, "}"])
    return BytesIO(body.encode())
