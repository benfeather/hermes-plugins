"""Speaks text with Hermes' own TTS, in the voice of a profile's companion."""

from typing import NamedTuple

from .hermes_tts import profile_tts, spoken_text
from .speech_settings import chosen_voice


class Speech(NamedTuple):
    """What was said, as the voice read it, and the audio file's bytes."""

    spoken: str
    audio: bytes


def speak(profile: str, text: str) -> Speech | None:
    """Say a text in the voice picked for the profile's companion, or in the profile's configured one,
    without its Markdown marks. None when nothing in it can be said, such as an emoji."""
    spoken = spoken_text(text)
    if spoken == "":
        return None
    with profile_tts(profile) as tts:
        voice = chosen_voice(profile, tts.provider) if tts.provider else None
        return Speech(spoken, tts.speak(spoken, voice))
