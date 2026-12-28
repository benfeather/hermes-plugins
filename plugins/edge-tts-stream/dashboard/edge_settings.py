"""The dashboard host scopes these routes to the profile in the request."""

import asyncio
from base64 import b64encode
from typing import ClassVar, Literal, cast

from edge_tts import list_voices
from edge_tts.communicate import Communicate
from fastapi import APIRouter, HTTPException
from hermes_cli.config import is_managed, load_config_readonly
from hermes_cli.managed_scope import managed_config_keys
from hermes_cli.plugins_state import save_plugin_setting
from pydantic import BaseModel, ConfigDict, Field

PLUGIN = "edge-tts-stream"
router = APIRouter()


class Settings(BaseModel):
    model_config: ClassVar[ConfigDict] = ConfigDict(extra="forbid", strict=True)
    voice: str = Field(
        default="en-US-AriaNeural", pattern=r"^[a-zA-Z0-9-]+$", max_length=120
    )
    rate: str = Field(default="+0%", pattern=r"^[+-][0-9]{1,3}%$")
    pitch: str = Field(default="+0Hz", pattern=r"^[+-][0-9]{1,3}Hz$")
    volume: str = Field(default="+0%", pattern=r"^[+-][0-9]{1,3}%$")
    output_format: Literal["auto", "mp3", "ogg", "wav"] = "auto"


class State(BaseModel):
    settings: Settings
    locked: list[str]


def section(value: object) -> dict[str, object]:
    if not isinstance(value, dict):
        raise HTTPException(409, "Invalid plugin settings")
    return cast(dict[str, object], value)


@router.get("/settings")
def read() -> State:
    values = load_config_readonly()
    for segment in ("plugins", "entries", PLUGIN, "settings"):
        values = section(values.get(segment, {}))
    managed = managed_config_keys()
    locked = [
        key
        for key in Settings.model_fields
        if is_managed() or f"plugins.entries.{PLUGIN}.settings.{key}" in managed
    ]
    return State(
        settings=Settings.model_validate(
            {key: values[key] for key in Settings.model_fields if key in values}
        ),
        locked=locked,
    )


def changes(settings: Settings) -> dict[str, str]:
    current = read()
    diff = {
        key: value
        for key, value in cast(dict[str, str], settings.model_dump()).items()
        if value != getattr(current.settings, key)
    }
    if set(diff).intersection(current.locked):
        raise HTTPException(403, "A managed setting cannot be changed.")
    return diff


@router.put("/settings")
def save(settings: Settings) -> State:
    try:
        for key, value in changes(settings).items():
            save_plugin_setting(PLUGIN, (key,), value)
    except PermissionError as error:
        raise HTTPException(
            403, "Settings are managed by the administrator."
        ) from error
    return read()


@router.get("/voices")
async def voices() -> list[dict[str, str]]:
    return [
        {"id": item["ShortName"], "language": item["Locale"], "gender": item["Gender"]}
        for item in await list_voices()
    ]


class Preview(BaseModel):
    settings: Settings
    text: str = Field(min_length=1, max_length=250)


@router.post("/preview")
async def preview(sample: Preview) -> dict[str, str]:
    s = sample.settings
    _ = changes(s)
    request = Communicate(
        sample.text, s.voice, rate=s.rate, pitch=s.pitch, volume=s.volume
    )
    audio = bytearray()
    async with asyncio.timeout(25):
        async for chunk in request.stream():
            if chunk["type"] == "audio" and "data" in chunk:
                audio.extend(chunk["data"])
    return {"mp3": b64encode(audio).decode("ascii")}
