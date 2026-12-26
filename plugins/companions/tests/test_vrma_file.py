import unittest
from io import BytesIO

from companions_backend.defaults import DEFAULTS
from companions_backend.uploads import RefusedFileError
from companions_backend.vrma_file import check_vrma
from made_up_files import PNG, glb, vrm1, vrma


class CheckVrmaTest(unittest.TestCase):
    def refusal(self, file: BytesIO) -> str:
        with self.assertRaises(RefusedFileError) as raised:
            check_vrma(file)
        return str(raised.exception)

    def test_takes_every_bundled_clip(self) -> None:
        clips = list((DEFAULTS / "clips").glob("*.vrma"))
        self.assertNotEqual(clips, [])
        for path in clips:
            with self.subTest(clip=path.stem), path.open("rb") as file:
                check_vrma(file)

    def test_takes_the_versions_the_stage_reads(self) -> None:
        for version in ("1.0", "1.0-draft", None):
            with self.subTest(version=version):
                check_vrma(vrma(spec_version=version))
        self.assertIn("2.0", self.refusal(vrma(spec_version="2.0")))

    def test_refuses_a_file_that_is_no_vrm_animation(self) -> None:
        for file in (BytesIO(b"text"), BytesIO(), BytesIO(PNG), vrm1(), glb({})):
            with self.subTest(start=file.getvalue()[:12]):
                self.assertIn("not a VRM animation", self.refusal(file))

    def test_refuses_a_file_cut_short(self) -> None:
        whole = vrma().getvalue()
        for length in (14, 40, len(whole) - 1):
            with self.subTest(length=length):
                self.assertIn("incomplete", self.refusal(BytesIO(whole[:length])))

    def test_refuses_a_description_that_is_no_gltf(self) -> None:
        self.assertIn("damaged", self.refusal(glb(["no", "object"])))

    def test_refuses_an_animation_that_moves_no_bone(self) -> None:
        for file in (vrma({"node": 7, "path": "rotation"}), vrma(animations=0)):
            self.assertIn("moves no bone", self.refusal(file))

    def test_refuses_what_the_stage_cannot_play_on_a_bone(self) -> None:
        self.assertIn("scale", self.refusal(vrma({"node": 0, "path": "scale"})))
