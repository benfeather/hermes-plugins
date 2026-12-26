#!/usr/bin/env python3
"""Shrinks a VRM's embedded textures with ImageMagick, leaving every glTF and VRM extension as it is.

shrink-textures.py IN.vrm OUT.vrm [--max-size PIXELS]

It rewrites the images' bytes alone: the JSON keeps its indices, so `VRM`, `VRMC_*` and any other
extension still point at the right data. A general glTF tool drops the extensions it doesn't know.
"""

import argparse
import json
import struct
import subprocess
from pathlib import Path
from typing import NotRequired, TypedDict, cast

JSON_CHUNK = 0x4E4F534A
BINARY_CHUNK = 0x004E4942


class BufferView(TypedDict):
    byteOffset: NotRequired[int]
    byteLength: int


class Image(TypedDict):
    bufferView: int
    mimeType: str


class Buffer(TypedDict):
    byteLength: int


class Gltf(TypedDict):
    buffers: list[Buffer]
    bufferViews: list[BufferView]
    images: list[Image]


def padded(data: bytes, filler: bytes) -> bytes:
    """The data filled up to the four-byte alignment glTF asks of every chunk and buffer view."""
    return data + filler * (-len(data) % 4)


def read_glb(data: bytes) -> tuple[Gltf, bytes]:
    json_length = struct.unpack_from("<I", data, 12)[0]
    gltf = cast("Gltf", json.loads(data[20 : 20 + json_length]))
    return gltf, data[28 + json_length :]


def write_glb(gltf: Gltf, binary: bytes) -> bytes:
    text = json.dumps(gltf, ensure_ascii=False, separators=(",", ":")).encode()
    text = padded(text, b" ")
    header = struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(binary))
    json_header = struct.pack("<II", len(text), JSON_CHUNK)
    binary_header = struct.pack("<II", len(binary), BINARY_CHUNK)
    return header + json_header + text + binary_header + binary


def shrink(image: bytes, mime_type: str, max_size: int) -> bytes:
    """The image within the size, in its own format, or as it was when that is no smaller."""
    kind = mime_type.removeprefix("image/")
    command = ["magick", f"{kind}:-", "-resize", f"{max_size}x{max_size}>", "-strip"]
    result = subprocess.run(
        [*command, f"{kind}:-"], input=image, capture_output=True, check=True
    )
    return min(image, result.stdout, key=len)


def shrink_textures(data: bytes, max_size: int) -> bytes:
    gltf, binary = read_glb(data)
    image_types = {image["bufferView"]: image["mimeType"] for image in gltf["images"]}
    packed = bytearray()
    for index, view in enumerate(gltf["bufferViews"]):
        start = view.get("byteOffset", 0)
        content = binary[start : start + view["byteLength"]]
        if index in image_types:
            content = shrink(content, image_types[index], max_size)
        view["byteOffset"] = len(packed)
        view["byteLength"] = len(content)
        packed += padded(content, b"\0")
    gltf["buffers"][0]["byteLength"] = len(packed)
    return write_glb(gltf, bytes(packed))


def main() -> None:
    parser = argparse.ArgumentParser(description="Shrinks a VRM's embedded textures.")
    _ = parser.add_argument("source", type=Path)
    _ = parser.add_argument("target", type=Path)
    _ = parser.add_argument("--max-size", type=int, default=1024)
    options = parser.parse_args()
    source, target = cast("Path", options.source), cast("Path", options.target)
    data = shrink_textures(source.read_bytes(), cast("int", options.max_size))
    _ = target.write_bytes(data)
    print(f"{target}: {len(data):,} bytes, from {source.stat().st_size:,}")


if __name__ == "__main__":
    main()
