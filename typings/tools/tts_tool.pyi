from collections.abc import Mapping

type _Config = Mapping[str, object]

def text_to_speech_tool(
    text: str,
    output_path: str | None = ...,
    speed: float | None = ...,
    instructions: str | None = ...,
    voice_id: str | None = ...,
    find_voices: Mapping[str, object] | None = ...,
) -> str: ...
def _load_tts_config() -> _Config: ...
def _get_provider(tts_config: _Config) -> str: ...
def _resolve_command_provider_config(
    provider: str, config: _Config
) -> _Config | None: ...
def _resolve_max_text_length(
    provider: str | None, tts_config: _Config | None = ...
) -> int: ...
def _split_text_for_tts(text: str, max_chars: int) -> list[str]: ...
def _text_to_speech_single(
    text: str,
    file_str: str,
    *,
    provider: str,
    tts_config: _Config,
    command_provider_config: _Config | None,
    want_opus: bool,
    instructions: str | None,
) -> str: ...
def wants_opus_voice(platform: str) -> bool: ...
