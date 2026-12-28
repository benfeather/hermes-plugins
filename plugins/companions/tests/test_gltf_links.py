import json
import struct
import unittest
from collections.abc import Callable
from io import BytesIO
from typing import cast

from companions_backend.uploads import RefusedFileError
from companions_backend.vrm_file import read_vrm
from companions_backend.vrma_file import check_vrma
from made_up_files import glb, vrm0, vrm1, vrma

CHECKED: list[tuple[Callable[[BytesIO], object], BytesIO]] = [
    (read_vrm, vrm0()),
    (read_vrm, vrm1()),
    (check_vrma, vrma()),
]
OUTSIDE = (
    "https://example.com/a.png",
    "//example.com/a.png",
    "http:a.bin",
    "a.bin",
    "blob:https://example.com/1",
    " data:,",
    "",
)


def described(file: BytesIO) -> dict[str, object]:
    """What the one chunk of a made-up file says."""
    return cast("dict[str, object]", json.loads(file.getvalue()[20:]))


class LinksTest(unittest.TestCase):
    def test_refuses_a_part_that_is_outside_the_file(self) -> None:
        for check, file in CHECKED:
            for part in ("images", "buffers"):
                for uri in OUTSIDE:
                    linked = glb({**described(file), part: [{}, {"uri": uri}]})
                    with (
                        self.subTest(check=check.__name__, part=part, uri=uri),
                        self.assertRaisesRegex(RefusedFileError, "outside itself"),
                    ):
                        _ = check(linked)

    def test_takes_parts_that_are_in_the_file(self) -> None:
        inside = [{"bufferView": 0}, {"uri": "data:image/png;base64,AA=="}]
        for check, file in CHECKED:
            with self.subTest(check=check.__name__):
                _ = check(glb({**described(file), "images": inside, "buffers": inside}))

    def test_refuses_a_second_description(self) -> None:
        """The stage's loader goes by the last one, which nothing here has read."""
        second = json.dumps({"images": [{"uri": OUTSIDE[0]}]}).encode()
        for check, file in CHECKED:
            chunks = file.getvalue()[12:] + struct.pack("<I4s", len(second), b"JSON")
            header = struct.pack("<4sII", b"glTF", 2, 12 + len(chunks) + len(second))
            with (
                self.subTest(check=check.__name__),
                self.assertRaisesRegex(RefusedFileError, "more than one description"),
            ):
                _ = check(BytesIO(header + chunks + second))
