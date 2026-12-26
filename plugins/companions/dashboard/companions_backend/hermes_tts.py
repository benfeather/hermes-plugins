"""The one door to the parts of Hermes' TTS that its plugin API does not promise.

Hermes takes a voice per call for ElevenLabs only, so for any other provider this hands its engines a
copy of the profile's TTS config with the voice changed. When a helper that takes is gone or has another
signature, the configured voice still speaks, and `refusal` says why no other one can.
"""
# pyright: reportPrivateUsage=false

import asyncio
import json
import logging
from collections.abc import Callable, Generator, Mapping
from contextlib import contextmanager
from inspect import signature
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import NamedTuple, Protocol, cast

type Config = Mapping[str, object]

logger = logging.getLogger(__name__)

CHANGED = (
    "This version of Hermes does not let the plugin pick a voice, so the companion speaks in the one "
    "Hermes is configured with."
)

# Where each of Hermes' own providers reads its voice, in its section of the config
VOICE_KEYS = {
    "deepinfra": "voice",
    "edge": "voice",
    "gemini": "voice",
    "kittentts": "voice",
    "minimax": "voice_id",
    "mistral": "voice_id",
    "openai": "voice",
    "piper": "voice",
    "xai": "voice_id",
}


class SpeechError(Exception):
    """Hermes could not speak. The message says why, in Hermes' words."""


class Voice(NamedTuple):
    """A voice that a provider offers, by the ID it takes and a name for the user."""

    id: str
    label: str


class _Synthesize(Protocol):
    def __call__(
        self,
        text: str,
        file_str: str,
        *,
        provider: str,
        tts_config: Config,
        command_provider_config: Config | None,
        want_opus: bool,
        instructions: str | None,
    ) -> str: ...


class _Helpers(NamedTuple):
    load_config: Callable[[], Config]
    provider_of: Callable[[Config], str]
    command_of: Callable[[str, Config], Config | None]
    limit_of: Callable[[str, Config], int]
    split: Callable[[str, int], list[str]]
    synthesize: _Synthesize


def _helpers() -> _Helpers:
    """Hermes' own helpers. It raises an ImportError when one is gone, and a TypeError when one no
    longer takes what it is called with here."""
    from tools.tts_tool import (
        _get_provider,
        _load_tts_config,
        _resolve_command_provider_config,
        _resolve_max_text_length,
        _split_text_for_tts,
        _text_to_speech_single,
        text_to_speech_tool,
    )

    _ = signature(_load_tts_config).bind()
    _ = signature(_get_provider).bind({})
    _ = signature(_resolve_command_provider_config).bind("", {})
    _ = signature(_resolve_max_text_length).bind("", {})
    _ = signature(_split_text_for_tts).bind("", 1)
    _ = signature(_text_to_speech_single).bind(
        "",
        "",
        provider="",
        tts_config={},
        command_provider_config=None,
        want_opus=False,
        instructions=None,
    )
    _ = signature(text_to_speech_tool).bind("", voice_id="")
    return _Helpers(
        _load_tts_config,
        _get_provider,
        _resolve_command_provider_config,
        _resolve_max_text_length,
        _split_text_for_tts,
        _text_to_speech_single,
    )


def _section(config: Config, name: str) -> Config:
    found = config.get(name)
    return cast("Config", found) if isinstance(found, Mapping) else {}


def _with_voice(config: Config, provider: str, voice: str) -> Config:
    key = VOICE_KEYS.get(provider)
    if key is not None:
        return {**config, provider: {**_section(config, provider), key: voice}}
    # Another plugin's provider reads the first. Hermes speaks with Edge for a name it does not know
    edge = {**_section(config, "edge"), "voice": voice}
    return {**config, "voice": voice, "edge": edge}


def _answer(answer: str) -> Mapping[str, object]:
    from agent.redact import redact_sensitive_text

    parsed = cast("Mapping[str, object]", json.loads(answer))
    if parsed.get("success") is not True:
        reason = str(parsed.get("error") or "Speech synthesis failed.")
        # A provider's error may quote the key it refused
        raise SpeechError(redact_sensitive_text(reason, force=True))
    return parsed


def _take_audio(paths: list[str]) -> bytes:
    """Read the files Hermes wrote, and remove them."""
    files = [Path(path) for path in paths]
    try:
        return b"".join(file.read_bytes() for file in files)
    finally:
        for file in files:
            file.unlink(missing_ok=True)


def _edge_voices() -> list[Voice]:
    from edge_tts import list_voices

    return [
        Voice(voice["ShortName"], voice["FriendlyName"])
        for voice in asyncio.run(list_voices())
    ]


def _elevenlabs_voices() -> list[Voice]:
    """The voices of the user's own account. Hermes hands them out in pages."""
    from tools.tts_tool import text_to_speech_tool

    voices: list[Voice] = []
    page: object = ""
    while page is not None:
        query = {"source": "account", "page_size": 100, "page": page}
        answer = _answer(text_to_speech_tool("", find_voices=query))
        for voice in cast("list[Mapping[str, str]]", answer["voices"]):
            voices.append(
                Voice(voice["voice_id"], voice.get("name") or voice["voice_id"])
            )
        page = answer.get("next_page")
    return voices


def _plugin_voices(provider: str) -> list[Voice]:
    from speech.synthesis.plugins import (
        _lookup_plugin_provider,
    )

    plugin = _lookup_plugin_provider(provider)
    if plugin is None:
        return _edge_voices()
    return [
        Voice(voice["id"], voice.get("display") or voice["id"])
        for voice in plugin.list_voices()
    ]


class ProfileTts:
    """The TTS a profile has configured, for as long as its scope is open."""

    def __init__(self, helpers: _Helpers | None) -> None:
        self._helpers: _Helpers | None = helpers
        self._config: Config = helpers.load_config() if helpers else {}
        self.provider: str | None = (
            helpers.provider_of(self._config) if helpers else None
        )
        self._command: Config | None = (
            helpers.command_of(self.provider, self._config)
            if helpers and self.provider
            else None
        )

    @property
    def refusal(self) -> str | None:
        """Why no voice can be picked here, for the user, or None when one can."""
        if self._helpers is None:
            return CHANGED
        if self.provider == "neutts":
            return (
                "NeuTTS copies the voice of a recording, so there is none to pick here. Set the "
                "recording as `tts.neutts.ref_audio` in Hermes' config."
            )
        if self._command and "{voice}" not in str(self._command["command"]):
            return (
                f"The command of the `{self.provider}` provider has no `{{voice}}` in it, so it "
                "always speaks in the same voice."
            )
        return None

    def voices(self) -> list[Voice]:
        """The voices the provider can list. It is empty when the user must know the voice's ID."""
        if self.refusal is not None or self.provider is None or self._command:
            return []
        try:
            if self.provider == "edge":
                return _edge_voices()
            if self.provider == "elevenlabs":
                return _elevenlabs_voices()
            if self.provider in VOICE_KEYS:
                return []
            return _plugin_voices(self.provider)
        except Exception:
            # An ID can still be typed, whatever a provider or its network does
            logger.warning(
                "Could not list the voices of %s", self.provider, exc_info=True
            )
            return []

    def speak(self, text: str, voice: str | None) -> bytes:
        """Say a text in that voice, or in the configured one when there is none or none can be
        picked. Returns the audio file's bytes."""
        from tools.tts_tool import text_to_speech_tool

        if voice is None or self.refusal is not None:
            answer = _answer(text_to_speech_tool(text))
        elif self.provider == "elevenlabs":
            answer = _answer(text_to_speech_tool(text, voice_id=voice))
        else:
            return self._speak_as(text, voice)
        return _take_audio(cast("list[str]", answer["file_paths"]))

    def _speak_as(self, text: str, voice: str) -> bytes:
        assert self._helpers is not None and self.provider is not None
        config = _with_voice(self._config, self.provider, voice)
        command = self._command and {**self._command, "voice": voice}
        # A command is told the format by its file's suffix
        named = command and (command.get("format") or command.get("output_format"))
        suffix = str(named or "mp3").lower().strip(" .")
        chunks = self._helpers.split(
            text, self._helpers.limit_of(self.provider, config)
        )
        audio: list[bytes] = []
        with TemporaryDirectory() as folder:
            for index, chunk in enumerate(chunks):
                answer = self._helpers.synthesize(
                    chunk,
                    str(Path(folder) / f"{index}.{suffix}"),
                    provider=self.provider,
                    tts_config=config,
                    command_provider_config=command,
                    want_opus=False,
                    instructions=None,
                )
                audio.append(_take_audio([str(_answer(answer)["file_path"])]))
        return b"".join(audio)


@contextmanager
def profile_tts(profile: str) -> Generator[ProfileTts]:
    """Open a profile's TTS, with its own home and secrets.

    The page asks as the launch profile, since Hermes answers for another one only if that profile has
    the plugin enabled too. Without Hermes' scope there is only the launch profile's TTS.
    """
    try:
        from hermes_cli.web_server_profiles import (
            _config_profile_scope,
        )

        scope = signature(_config_profile_scope).bind(profile) and _config_profile_scope
    except (ImportError, TypeError) as error:
        logger.warning("Hermes' profile scope has changed: %s", error)
        yield ProfileTts(None)
        return
    try:
        helpers = _helpers()
    except (ImportError, TypeError) as error:
        logger.warning("Hermes' TTS helpers have changed: %s", error)
        helpers = None
    with scope(profile):
        yield ProfileTts(helpers)


def spoken_text(text: str) -> str:
    """The text as Hermes reads it aloud, without its Markdown marks. It is empty when nothing in it
    can be said, such as an emoji."""
    from speech.synthesis.text_normalize import prepare_spoken_text

    return prepare_spoken_text(text, max_chars=None)
