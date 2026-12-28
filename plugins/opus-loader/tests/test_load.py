import sys
import tempfile
from pathlib import Path
from unittest import TestCase
from unittest.mock import Mock, patch

opus = Mock()
with patch.dict(sys.modules, {"discord": Mock(opus=opus), "discord.opus": opus}):
    import __init__ as plugin  # pyright: ignore[reportImplicitRelativeImport]


class LoadTests(TestCase):
    def loaded(
        self, packaged: str | None, *, is_loaded: bool = False, broken: int = 0
    ) -> list[str]:
        tried: list[str] = []

        def load(name: str) -> None:
            tried.append(name)
            if len(tried) <= broken:
                raise OSError

        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "libopus-path"
            if packaged is not None:
                _ = path.write_text(f"{packaged}\n")
            with (
                patch.object(plugin, "PACKAGED_PATH", path),
                patch("ctypes.util.find_library", return_value=None),
                patch.object(opus, "is_loaded", Mock(return_value=is_loaded)),
                patch.object(opus, "load_opus", load),
            ):
                plugin.register(None)
        return tried

    def test_loads_the_packaged_library(self) -> None:
        self.assertEqual(
            self.loaded("/store/lib/libopus.so"), ["/store/lib/libopus.so"]
        )

    def test_falls_back_when_a_candidate_fails(self) -> None:
        self.assertEqual(
            self.loaded("/gone/libopus.so", broken=1),
            ["/gone/libopus.so", "libopus.so.0"],
        )

    def test_leaves_a_loaded_codec_alone(self) -> None:
        self.assertEqual(self.loaded(None, is_loaded=True), [])

    def test_warns_when_nothing_loads(self) -> None:
        with self.assertLogs(level="WARNING"):
            _ = self.loaded(None, broken=1)
