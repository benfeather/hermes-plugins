import unittest
from io import BytesIO

from companions_backend.defaults import AVATAR
from companions_backend.uploads import RefusedFileError
from companions_backend.vrm_file import read_vrm
from made_up_files import BONES, glb, vrm0, vrm1


class ReadVrmTest(unittest.TestCase):
    def test_reads_what_a_vrm_1_says_of_itself(self) -> None:
        details = read_vrm(
            vrm1(
                {
                    "name": "Mio",
                    "authors": ["Ann", "Bo"],
                    "avatarPermission": "onlyAuthor",
                    "allowRedistribution": False,
                    "thumbnailImage": 3,
                }
            )
        )
        self.assertEqual((details.name, details.authors), ("Mio", ["Ann", "Bo"]))
        self.assertEqual(
            details.licence,
            {"avatarPermission": "onlyAuthor", "allowRedistribution": False},
        )

    def test_reads_what_a_vrm_0_says_of_itself(self) -> None:
        meta = {"title": "Rin", "author": "Cy", "licenseName": "CC0", "reference": ""}
        details = read_vrm(vrm0(meta))
        self.assertEqual((details.name, details.authors), ("Rin", ["Cy"]))
        self.assertEqual(details.licence, {"licenseName": "CC0"})

    def test_reads_a_model_that_does_not_say_who_made_it(self) -> None:
        for file in (vrm0(), vrm1()):
            details = read_vrm(file)
            self.assertEqual((details.name, details.authors), ("", []))

    def test_reads_the_bundled_avatar(self) -> None:
        with AVATAR.open("rb") as file:
            self.assertEqual(read_vrm(file).licence["licenseName"], "CC0")

    def test_refuses_what_the_stage_could_not_show(self) -> None:
        whole = vrm1().getvalue()
        files = {
            "not a 3D model": BytesIO(b"just some text, renamed"),
            "not a 3D model at all": BytesIO(),
            "no VRM data": glb({"asset": {"version": "2.0"}}),
            "no humanoid": vrm1(bones=[]),
            "lacks: leftHand, spine": vrm0(
                bones=[bone for bone in BONES if bone not in ("spine", "leftHand")]
            ),
            "VRM 2.0": vrm1(spec_version="2.0"),
            "incomplete": BytesIO(whole[:-8]),
            "is incomplete": BytesIO(whole[:14]),
            "damaged": BytesIO(whole.replace(b'{"ext', b'["ext')),
            "is damaged": BytesIO(whole.replace(b"JSON", b"BIN\0")),
        }
        for reason, file in files.items():
            with (
                self.subTest(reason=reason),
                self.assertRaisesRegex(RefusedFileError, reason),
            ):
                _ = read_vrm(file)

    def test_an_unset_bone_of_a_vrm_0_is_missing(self) -> None:
        with self.assertRaisesRegex(RefusedFileError, "no humanoid"):
            _ = read_vrm(vrm0(node=-1))
