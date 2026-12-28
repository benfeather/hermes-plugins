import json
import struct
import unittest
from pathlib import Path
from typing import cast

from companions_backend.defaults import DEFAULTS
from companions_backend.routes import read_default_avatar, read_default_clip
from fastapi import HTTPException


def gltf_json(path: Path) -> dict[str, object]:
    data = path.read_bytes()
    length = struct.unpack_from("<I", data, 12)[0]
    return cast("dict[str, object]", json.loads(data[20 : 20 + length]))


class DefaultsTest(unittest.TestCase):
    def test_every_bundled_asset_has_a_cc0_notice(self) -> None:
        assets = [*DEFAULTS.rglob("*.vrm"), *DEFAULTS.rglob("*.vrma")]
        self.assertTrue(assets)
        for asset in assets:
            with self.subTest(asset=asset.name):
                notice = asset.with_name(f"{asset.name}.license.md").read_text()
                self.assertIn("CC0 1.0", notice)
                self.assertIn("**Source**", notice)

    def test_every_bundled_avatar_says_cc0_itself(self) -> None:
        for avatar in DEFAULTS.rglob("*.vrm"):
            extensions = cast("dict[str, object]", gltf_json(avatar)["extensions"])
            vrm = cast("dict[str, dict[str, str]]", extensions["VRM"])
            self.assertEqual(vrm["meta"]["licenseName"], "CC0")

    def test_serves_the_avatar(self) -> None:
        extensions = gltf_json(Path(read_default_avatar().path))["extensionsUsed"]
        self.assertIn("VRM", cast("list[str]", extensions))

    def test_serves_each_bundled_clip_by_name(self) -> None:
        for clip in (DEFAULTS / "clips").glob("*.vrma"):
            self.assertEqual(Path(read_default_clip(clip.stem).path), clip)

    def test_refuses_a_name_that_is_no_bundled_clip(self) -> None:
        for name in ("dance", "../avatar", "idle.vrma"):
            with self.subTest(name=name), self.assertRaises(HTTPException) as raised:
                _ = read_default_clip(name)
            self.assertEqual(raised.exception.status_code, 404)
