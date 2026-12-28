"""Stand-ins for the Hermes modules that speech goes through, over a temporary audio cache."""

import json
from collections.abc import Generator, Mapping
from contextlib import contextmanager
from pathlib import Path
from types import ModuleType
from typing import cast

type Config = dict[str, object]

# Where a stand-in provider reads its voice, as Hermes' own do
VOICE_KEYS = {"edge": "voice", "elevenlabs": "voice_id", "neutts": "voice"}


def section(config: Mapping[str, object], name: str) -> Mapping[str, object]:
    found = config.get(name)
    return cast("Config", found) if isinstance(found, dict) else {}


class PluginProvider:
    """A TTS provider that another plugin registered as `parrot`."""

    def list_voices(self) -> list[dict[str, str]]:
        return [{"id": "polly", "display": "Polly"}, {"id": "jack"}]


class HermesTts:
    """Hermes' TTS. Its audio names the profile and the voice it spoke as."""

    def __init__(self, cache: Path) -> None:
        self.cache: Path = cache
        self.profile: str = "launch"
        self.error: str | None = None
        self.limit: int = 1000
        self.configs: dict[str, Config] = {}

    @contextmanager
    def scope(self, profile: str) -> Generator[None]:
        previous, self.profile = self.profile, profile
        try:
            yield
        finally:
            self.profile = previous

    def config(self) -> Config:
        return self.configs.get(self.profile, {"edge": {"voice": "configured"}})

    def provider(self, tts_config: Config) -> str:
        return str(tts_config.get("provider", "edge"))

    def command(self, provider: str, tts_config: Config) -> Config | None:
        named = section(section(tts_config, "providers"), provider)
        return dict(named) if "command" in named else None

    def single(
        self,
        text: str,
        file_str: str,
        *,
        provider: str,
        tts_config: Config,
        command_provider_config: Config | None,
        want_opus: bool,
        instructions: str | None,
    ) -> str:
        assert not want_opus and instructions is None
        if self.error is not None:
            return json.dumps({"success": False, "error": self.error})
        if command_provider_config is not None:
            voice = command_provider_config.get("voice")
        elif provider in VOICE_KEYS:
            voice = section(tts_config, provider).get(VOICE_KEYS[provider])
        elif provider == "parrot":
            voice = tts_config.get("voice")
        else:
            voice = section(tts_config, "edge").get("voice")
        _ = Path(file_str).write_text(f"{self.profile} as {voice}: {text}.")
        return json.dumps({"success": True, "file_path": file_str})

    def speak(
        self,
        text: str,
        voice_id: str | None = None,
        find_voices: Mapping[str, object] | None = None,
    ) -> str:
        if find_voices is not None:
            return self.find(find_voices)
        config = self.config()
        if voice_id is not None:
            config = {**config, "elevenlabs": {"voice_id": voice_id}}
        provider = self.provider(config)
        path = str(self.cache / "tts.mp3")
        answer = self.single(
            text,
            path,
            provider=provider,
            tts_config=config,
            command_provider_config=self.command(provider, config),
            want_opus=False,
            instructions=None,
        )
        found = cast("dict[str, object]", json.loads(answer))
        return json.dumps({**found, "file_paths": [path]})

    def limit_of(self, _provider: str, _config: Config) -> int:
        return self.limit

    def find(self, query: Mapping[str, object]) -> str:
        if query.get("page") == "second":
            return json.dumps(
                {"success": True, "voices": [{"voice_id": "b2"}], "next_page": None}
            )
        voices = [{"voice_id": "a1", "name": "Ann"}]
        return json.dumps({"success": True, "voices": voices, "next_page": "second"})

    async def edge_voices(self) -> list[dict[str, str]]:
        if self.error is not None:
            raise OSError(self.error)
        return [{"ShortName": "en-GB-Ryan", "FriendlyName": "Ryan, English"}]

    def modules(self) -> dict[str, ModuleType]:
        members: dict[str, dict[str, object]] = {
            "agent": {},
            "agent.redact": {"redact_sensitive_text": without_keys},
            "edge_tts": {"list_voices": self.edge_voices},
            "hermes_cli": {},
            "hermes_cli.web_server_profiles": {"_config_profile_scope": self.scope},
            "speech": {},
            "speech.synthesis": {},
            "speech.synthesis.plugins": {"_lookup_plugin_provider": plugin_provider},
            "speech.synthesis.text_normalize": {"prepare_spoken_text": without_marks},
            "tools": {},
            "tools.tts_tool": {
                "text_to_speech_tool": self.speak,
                "_load_tts_config": self.config,
                "_get_provider": self.provider,
                "_resolve_command_provider_config": self.command,
                "_resolve_max_text_length": self.limit_of,
                "_split_text_for_tts": split,
                "_text_to_speech_single": self.single,
            },
        }
        modules = {name: ModuleType(name) for name in members}
        for name, module in modules.items():
            module.__dict__.update(members[name])
        return modules


def without_marks(text: str, max_chars: int | None) -> str:
    return text.strip("*-")[:max_chars]


def without_keys(text: str, *, force: bool) -> str:
    return text.replace("key-123", "***") if force else text


def split(text: str, max_chars: int) -> list[str]:
    return [text[at : at + max_chars] for at in range(0, len(text), max_chars)]


def plugin_provider(key: str) -> PluginProvider | None:
    return PluginProvider() if key == "parrot" else None
