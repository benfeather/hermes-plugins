import unittest
from io import BytesIO

from companions_backend.mixamo_file import check_mixamo, is_fbx
from companions_backend.uploads import RefusedFileError
from made_up_files import MIXAMO, PNG, ascii_fbx, fbx, vrma


class CheckMixamoTest(unittest.TestCase):
    def refusal(self, file: BytesIO) -> str:
        with self.assertRaises(RefusedFileError) as raised:
            check_mixamo(file)
        return str(raised.exception)

    def test_tells_an_fbx_by_its_content(self) -> None:
        for file in (fbx(), fbx([]), ascii_fbx()):
            self.assertTrue(is_fbx(file))
        for file in (vrma(), BytesIO(PNG), BytesIO(b"text"), BytesIO()):
            self.assertFalse(is_fbx(file))

    def test_takes_a_mixamo_animation_of_each_format(self) -> None:
        # Offsets are wider from 7500 on
        for file in (fbx(version=7400), fbx(version=7700), ascii_fbx()):
            with self.subTest(start=file.getvalue()[:27]):
                check_mixamo(file)

    def test_takes_a_rig_whose_names_are_numbered(self) -> None:
        check_mixamo(fbx([("Model", "mixamorig7:Hips"), *MIXAMO[1:]]))

    def test_refuses_any_other_fbx_and_names_mixamo(self) -> None:
        others = {
            "another rig": [("Model", "Bip001 Pelvis"), *MIXAMO[1:]],
            "another animation": [MIXAMO[0], ("AnimationStack", "Take 001"), MIXAMO[2]],
            "a character that does not move": MIXAMO[:2],
            "nothing": [],
        }
        for what, objects in others.items():
            for file in (fbx(objects), ascii_fbx(objects)):
                with self.subTest(what):
                    self.assertIn("Mixamo", self.refusal(file))

    def test_refuses_a_file_cut_short(self) -> None:
        whole = fbx().getvalue()
        for length in (24, 60, 120):
            with self.subTest(length=length):
                self.assertIn("incomplete", self.refusal(BytesIO(whole[:length])))

    def test_refuses_a_node_that_ends_before_it_starts(self) -> None:
        whole = bytearray(fbx().getvalue())
        whole[27:35] = (5).to_bytes(8, "little")
        self.assertIn("damaged", self.refusal(BytesIO(whole)))
