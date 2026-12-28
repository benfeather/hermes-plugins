"""The routes behind the drawer's voice field and its spoken-style switch."""

from typing import Annotated

from fastapi import APIRouter
from pydantic import BaseModel, StringConstraints

from .hermes_tts import profile_tts
from .speech_settings import (
    choose_voice,
    chosen_voice,
    set_spoken_style,
    wants_spoken_style,
)

router = APIRouter(prefix="/speech-settings/{companion}")


class ChosenVoice(BaseModel):
    """The voice to speak in at one TTS provider. None, or an empty one, is the configured voice."""

    provider: str
    voice: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None
    )


class VoiceSettings(BaseModel):
    """The provider that the profile's Hermes config names, and the voice picked there, if any."""

    provider: str | None
    voice: str | None
    refusal: str | None
    """Why no voice can be picked, for the user."""


class ListedVoice(BaseModel):
    """A voice the provider offers, by the ID it takes and a name for the user."""

    id: str
    label: str


class SpokenStyle(BaseModel):
    """Whether the companion is asked for spoken-style replies."""

    on: bool


@router.get("/voice")
def read_voice(companion: str) -> VoiceSettings:
    """The voice of that profile's companion, and whether one can be picked."""
    with profile_tts(companion) as tts:
        provider, refusal = tts.provider, tts.refusal
    voice = chosen_voice(companion, provider) if provider else None
    return VoiceSettings(provider=provider, voice=voice, refusal=refusal)


@router.put("/voice")
def write_voice(companion: str, chosen: ChosenVoice) -> ChosenVoice:
    """Pick the voice of that profile's companion at the provider the page shows."""
    choose_voice(companion, chosen.provider, chosen.voice or None)
    return chosen


@router.get("/voices")
def list_voices(companion: str) -> list[ListedVoice]:
    """The voices that profile's provider can list. Empty when an ID must be typed."""
    with profile_tts(companion) as tts:
        return [ListedVoice(id=voice.id, label=voice.label) for voice in tts.voices()]


@router.get("/spoken-style")
def read_spoken_style(companion: str) -> SpokenStyle:
    """Whether that profile's companion is asked for spoken-style replies."""
    return SpokenStyle(on=wants_spoken_style(companion))


@router.put("/spoken-style")
def write_spoken_style(companion: str, style: SpokenStyle) -> SpokenStyle:
    """Ask that profile's companion for spoken-style replies, or stop, from its next conversation."""
    set_spoken_style(companion, style.on)
    return style
