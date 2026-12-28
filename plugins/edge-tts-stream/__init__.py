"""Stream Edge MP3 frames to Hermes without waiting for a complete sentence file."""

import asyncio
import subprocess
import tempfile
from collections.abc import Generator, Iterator
from pathlib import Path
from typing import Protocol

from agent.tts_provider import TTSProvider
from av import AudioResampler, CodecContext
from edge_tts.communicate import Communicate
from edge_tts.typing import TTSChunk
from hermes_constants import reset_hermes_home_override, set_hermes_home_override
from typing_extensions import override


class Policy(Protocol):
    def profile_home(self) -> str: ...


class PluginContext(Protocol):
    policy: Policy

    def get_config(self, key: str, default: str) -> str: ...
    def register_tts_provider(self, provider: TTSProvider) -> object: ...


class EdgeStream(TTSProvider):
    streams_pcm: bool = True
    stream_sample_rate: int = 24000

    def __init__(self, ctx: PluginContext) -> None:
        self._ctx: PluginContext = ctx
        self._home: str = ctx.policy.profile_home()

    @property
    @override
    def voice_compatible(self) -> bool:
        from gateway.session_context import get_session_env
        from tools.tts_tool import wants_opus_voice

        platform = get_session_env("HERMES_SESSION_PLATFORM", "").lower()
        return platform == "discord" or wants_opus_voice(platform)

    @property
    @override
    def name(self) -> str:
        return "edge-tts-stream"

    def _request(self, text: str) -> tuple[Communicate, str]:
        # Streaming workers may have no ambient profile. Read the owner's current
        # settings for each utterance so a dashboard save takes effect immediately.
        token = set_hermes_home_override(self._home)
        try:
            get = self._ctx.get_config
            return Communicate(
                text,
                get("voice", "en-US-AriaNeural"),
                rate=get("rate", "+0%"),
                pitch=get("pitch", "+0Hz"),
                volume=get("volume", "+0%"),
            ), get("output_format", "auto")
        finally:
            reset_hermes_home_override(token)

    @override
    def synthesize(self, text: str, output_path: str, **kwargs: object) -> str:
        request, selected = self._request(text)
        if selected == "auto":
            selected = "ogg" if self.voice_compatible else kwargs.get("format", "mp3")
        if selected == "opus":
            selected = "ogg"
        if selected not in ("ogg", "wav"):
            path = str(Path(output_path).with_suffix(".mp3"))
            request.save_sync(path)
            return path
        path = str(Path(output_path).with_suffix("." + selected))
        codec = "libopus" if selected == "ogg" else "pcm_s16le"
        with tempfile.TemporaryDirectory() as folder:
            source = str(Path(folder) / "speech.mp3")
            request.save_sync(source)
            _ = subprocess.run(
                [
                    "ffmpeg",
                    "-nostdin",
                    "-loglevel",
                    "error",
                    "-y",
                    "-i",
                    source,
                    "-c:a",
                    codec,
                    "-ac",
                    "1",
                    path,
                ],
                check=True,
                timeout=30,
            )
        return path

    @override
    def stream(
        self, text: str, *, format: str = "opus", **kwargs: object
    ) -> Generator[bytes]:
        if format != "pcm":
            raise NotImplementedError("Edge streams PCM only")
        decoder = CodecContext.create("mp3", "r")
        resampler = AudioResampler(
            format="s16", layout="mono", rate=self.stream_sample_rate
        )

        def decode(data: bytes | None) -> Iterator[bytes]:
            # PyAV leaves the parsed packet’s stream type unspecified.
            for packet in decoder.parse(data):  # pyright: ignore[reportUnknownVariableType, reportUnknownMemberType]
                for frame in decoder.decode(packet):  # pyright: ignore[reportUnknownMemberType]
                    for pcm in resampler.resample(frame):
                        yield bytes(pcm.planes[0])[: pcm.samples * 2]

        # Hermes prefetches sentences concurrently. Each worker owns its socket and
        # decoder, and leaving the iterator early closes the async generator.
        with asyncio.Runner() as runner:
            request, _ = self._request(text)
            chunks = request.stream()

            async def next_chunk() -> TTSChunk | None:
                return await anext(chunks, None)

            while (chunk := runner.run(next_chunk())) is not None:
                if chunk["type"] == "audio" and "data" in chunk:
                    yield from decode(chunk["data"])
            yield from decode(None)


def register(ctx: PluginContext) -> None:
    _ = ctx.register_tts_provider(EdgeStream(ctx))
