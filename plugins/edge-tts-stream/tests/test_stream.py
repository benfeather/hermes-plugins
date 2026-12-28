import asyncio
import sys
import tempfile
from collections.abc import AsyncIterator
from pathlib import Path
from unittest import TestCase
from unittest.mock import Mock, patch

from edge_tts.communicate import Communicate
from edge_tts.typing import TTSChunk

with patch.dict(
    sys.modules,
    {"agent.tts_provider": Mock(TTSProvider=object), "hermes_constants": Mock()},
):
    import __init__ as plugin  # pyright: ignore[reportImplicitRelativeImport]

# One silent MPEG-2 Layer III frame at 48 kbps, 24 kHz mono.
FRAME = bytes.fromhex("fff364c4") + bytes(140)


class Context:
    provider: plugin.EdgeStream | None = None
    policy: plugin.Policy = Mock(profile_home=lambda: "/tmp/hermes-test")

    def get_config(self, key: str, default: str) -> str:
        settings = {"voice": "en-IE-EmilyNeural", "rate": "+10%", "pitch": "+15Hz"}
        return settings.get(key, default)

    def register_tts_provider(self, provider: object) -> None:
        assert isinstance(provider, plugin.EdgeStream)
        self.provider = provider


class StreamTests(TestCase):
    def provider(self) -> plugin.EdgeStream:
        ctx = Context()
        plugin.register(ctx)
        provider = ctx.provider
        assert provider is not None
        self.assertEqual(provider.name, "edge-tts-stream")
        self.assertTrue(provider.streams_pcm)
        self.assertEqual(provider.stream_sample_rate, 24000)
        return provider

    def test_plays_before_eof_and_reassembles_split_frames(self) -> None:
        finished = False

        async def stream() -> AsyncIterator[TTSChunk]:
            nonlocal finished
            yield {"type": "SentenceBoundary"}
            yield {"type": "audio", "data": FRAME[:13]}
            yield {"type": "audio", "data": FRAME[13:] + FRAME}
            yield {"type": "audio", "data": FRAME}
            finished = True

        with patch.object(
            Communicate, "stream", stream_method := Mock(side_effect=stream)
        ):
            audio = self.provider().stream("Hello", format="pcm")
            first = next(audio)
            self.assertFalse(finished)
            self.assertEqual(first, bytes(576 * 2))
            self.assertEqual(b"".join(audio), first * 2)
            self.assertTrue(finished)
            stream_method.assert_called_once()

    def test_interrupt_closes_the_source(self) -> None:
        closed = False

        async def stream() -> AsyncIterator[TTSChunk]:
            nonlocal closed
            try:
                yield {"type": "audio", "data": FRAME * 2}
                self.fail("Read past interruption")
            finally:
                await asyncio.sleep(0)
                closed = True

        with patch.object(Communicate, "stream", Mock(side_effect=stream)):
            audio = self.provider().stream("Hello", format="pcm")
            _ = next(audio)
            audio.close()
            self.assertTrue(closed)

    def test_file_requests_use_the_configured_voice(self) -> None:
        save = Mock()
        with (
            patch.object(plugin.EdgeStream, "voice_compatible", False),
            patch.object(
                plugin, "Communicate", return_value=Mock(save_sync=save)
            ) as client,
        ):
            self.assertEqual(self.provider().synthesize("Hello", "out.wav"), "out.mp3")
            client.assert_called_once_with(
                "Hello", "en-IE-EmilyNeural", rate="+10%", pitch="+15Hz", volume="+0%"
            )
            save.assert_called_once_with("out.mp3")

    def test_output_containers_and_auto_voice_messages(self) -> None:
        def save(path: str) -> None:
            _ = Path(path).write_bytes(FRAME * 24)

        with (
            tempfile.TemporaryDirectory() as directory,
            patch.object(plugin, "Communicate", return_value=Mock(save_sync=save)),
        ):
            for fmt, voice, header in (
                ("wav", False, b"RIFF"),
                ("ogg", False, b"OggS"),
                ("auto", True, b"OggS"),
                ("auto", False, FRAME[:4]),
            ):
                with (
                    self.subTest(fmt=fmt, voice=voice),
                    patch.object(plugin.EdgeStream, "voice_compatible", voice),
                    patch.object(
                        Context,
                        "get_config",
                        side_effect={"output_format": fmt}.get,
                    ),
                ):
                    path = Path(
                        self.provider().synthesize(
                            "Test", str(Path(directory) / "sample.mp3")
                        )
                    )
                    data = path.read_bytes()
                    self.assertEqual(data[:4], header)
                    if header == b"OggS":
                        self.assertIn(b"OpusHead", data)
