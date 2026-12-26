import json
import runpy
import struct
import unittest
from collections.abc import Callable
from pathlib import Path
from typing import cast
from unittest import mock

SCRIPT = Path(__file__).parent.parent / "scripts" / "shrink-textures.py"
script = cast("dict[str, Callable[..., bytes]]", runpy.run_path(str(SCRIPT)))


def glb(gltf: dict[str, object], binary: bytes) -> bytes:
    text = json.dumps(gltf).encode()
    text += b" " * (-len(text) % 4)
    chunks = struct.pack("<II", len(text), 0x4E4F534A) + text
    chunks += struct.pack("<II", len(binary), 0x004E4942) + binary
    return struct.pack("<4sII", b"glTF", 2, 12 + len(chunks)) + chunks


class ShrinkTexturesTest(unittest.TestCase):
    def test_moves_the_data_after_a_shrunk_image_and_keeps_the_extensions(self) -> None:
        gltf: dict[str, object] = {
            "buffers": [{"byteLength": 16}],
            "bufferViews": [
                {"byteOffset": 0, "byteLength": 12},
                {"byteOffset": 12, "byteLength": 4},
            ],
            "images": [{"bufferView": 0, "mimeType": "image/png"}],
            "extensions": {"VRM": {"meta": {"licenseName": "CC0"}}},
        }
        magick = mock.Mock(stdout=b"small")
        with mock.patch("subprocess.run", return_value=magick):
            data = script["shrink_textures"](glb(gltf, b"a big image.mesh"), 1024)
        length = struct.unpack_from("<I", data, 12)[0]
        shrunk = cast("dict[str, object]", json.loads(data[20 : 20 + length]))
        binary = data[28 + length :]
        image, mesh = cast("list[dict[str, int]]", shrunk["bufferViews"])
        for view, content in ((image, b"small"), (mesh, b"mesh")):
            start = view["byteOffset"]
            self.assertEqual(binary[start : start + view["byteLength"]], content)
        self.assertEqual(shrunk["extensions"], gltf["extensions"])
        self.assertEqual(struct.unpack_from("<I", data, 8)[0], len(data))
