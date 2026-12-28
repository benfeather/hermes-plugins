"""Stream Edge MP3 frames to Hermes without waiting for a complete sentence file."""

import asyncio
from collections.abc import Generator, Iterator
from pathlib import Path
from typing import Protocol

from agent.tts_provider import TTSProvider
from av import AudioResampler, CodecContext
from edge_tts.communicate import Communicate
from edge_tts.typing import TTSChunk
from typing_extensions import override


class PluginContext(Protocol):
    def get_config(self, key: str, default: str) -> str: ...
    def register_tts_provider(self, provider: TTSProvider) -> object: ...


class EdgeStream(TTSProvider):
    streams_pcm: bool = True
    stream_sample_rate: int = 24000

    def __init__(self, ctx: PluginContext) -> None:
        self.voice: str = ctx.get_config("voice", "en-US-AriaNeural")
        self.rate: str = ctx.get_config("rate", "+0%")
        self.pitch: str = ctx.get_config("pitch", "+0Hz")

    @property
    @override
    def name(self) -> str:
        return "edge-tts-stream"

    def _request(self, text: str) -> Communicate:
        return Communicate(text, self.voice, rate=self.rate, pitch=self.pitch)

    @override
    def synthesize(self, text: str, output_path: str, **kwargs: object) -> str:
        path = str(Path(output_path).with_suffix(".mp3"))
        self._request(text).save_sync(path)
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
            chunks = self._request(text).stream()

            async def next_chunk() -> TTSChunk | None:
                return await anext(chunks, None)

            while (chunk := runner.run(next_chunk())) is not None:
                if chunk["type"] == "audio" and "data" in chunk:
                    yield from decode(chunk["data"])
            yield from decode(None)


def register(ctx: PluginContext) -> None:
    _ = ctx.register_tts_provider(EdgeStream(ctx))
