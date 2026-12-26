"""Speaks text with Hermes' own TTS, as the profile of a companion has it configured."""

import json
from collections.abc import Mapping
from pathlib import Path
from typing import NamedTuple, cast


class Speech(NamedTuple):
    """What was said, as the voice read it, and the audio file's bytes."""

    spoken: str
    audio: bytes


class SpeechError(Exception):
    """Hermes could not speak. The message says why, in Hermes' words."""


def _take_audio(paths: list[str]) -> bytes:
    """Read the files Hermes left in the profile's audio cache, and remove them."""
    files = [Path(path) for path in paths]
    try:
        return b"".join(file.read_bytes() for file in files)
    finally:
        for file in files:
            file.unlink(missing_ok=True)


def speak(profile: str, text: str) -> Speech | None:
    """Say a text in the profile's configured voice, without its Markdown marks. None when nothing in
    it can be said, such as an emoji.

    The page asks as the launch profile, since Hermes answers for another one only if that profile
    has the plugin enabled too. The profile's home and secrets come from Hermes' own scope instead.
    """
    from agent.redact import redact_sensitive_text
    from hermes_cli.web_server_profiles import (
        _config_profile_scope,  # pyright: ignore[reportPrivateUsage] -- Hermes has no public one
    )
    from speech.synthesis.text_normalize import prepare_spoken_text
    from tools.tts_tool import text_to_speech_tool

    spoken = prepare_spoken_text(text, max_chars=None)
    if spoken == "":
        return None
    with _config_profile_scope(profile):
        answer = cast("Mapping[str, object]", json.loads(text_to_speech_tool(spoken)))
    if answer.get("success") is not True:
        reason = str(answer.get("error") or "Speech synthesis failed.")
        # A provider's error may quote the key it refused
        raise SpeechError(redact_sensitive_text(reason, force=True))
    return Speech(spoken, _take_audio(cast("list[str]", answer["file_paths"])))
