"""The route the page speaks through."""

from base64 import b64encode

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from .hermes_tts import SpeechError
from .speech import speak

router = APIRouter()


class SpeechRequest(BaseModel):
    """A text for the companion of a profile to say."""

    companion: str
    text: str


class SpokenText(BaseModel):
    """What was said, and its audio file in Base64. Both are empty when there was nothing to say."""

    spoken: str
    audio: str


@router.post("/speech")
def speak_text(request: SpeechRequest) -> SpokenText:
    """Say a text in the voice of that profile's companion."""
    try:
        speech = speak(request.companion, request.text)
    except SpeechError as error:
        raise HTTPException(502, str(error)) from error
    if speech is None:
        return SpokenText(spoken="", audio="")
    return SpokenText(
        spoken=speech.spoken, audio=b64encode(speech.audio).decode("ascii")
    )
