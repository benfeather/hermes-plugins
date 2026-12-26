import sys
import tempfile
import unittest
from base64 import b64decode
from pathlib import Path
from typing import override
from unittest import mock

from companions_backend.speech_routes import SpeechRequest, SpokenText, speak_text
from companions_backend.speech_settings_routes import (
    ChosenVoice,
    VoiceSettings,
    list_voices,
    read_voice,
    write_voice,
)
from fastapi import HTTPException
from hermes_modules import hermes_homes
from hermes_tts_modules import HermesTts, without_keys


def say(text: str, companion: str = "coder") -> SpokenText:
    return speak_text(SpeechRequest(companion=companion, text=text))


def heard(text: str, companion: str = "coder") -> str:
    return b64decode(say(text, companion).audio).decode()


def choose(voice: str | None, companion: str = "coder", provider: str = "edge") -> None:
    _ = write_voice(companion, ChosenVoice(provider=provider, voice=voice))


class SpeechCase(unittest.TestCase):
    tts: HermesTts = HermesTts(Path())

    @override
    def setUp(self) -> None:
        _ = self.enterContext(hermes_homes())
        self.tts = HermesTts(Path(self.enterContext(tempfile.TemporaryDirectory())))
        self.enterContext(mock.patch.dict(sys.modules, self.tts.modules()))

    def configure(self, provider: str, **config: object) -> None:
        self.tts.configs["coder"] = {"provider": provider, **config}

    def settings(self) -> VoiceSettings:
        return read_voice("coder")


class SpeechTest(SpeechCase):
    def test_it_speaks_as_the_companions_profile_and_leaves_no_file(self) -> None:
        said = say("**Hello**", companion="coder")
        self.assertEqual(said.spoken, "Hello")
        self.assertEqual(b64decode(said.audio), b"coder as configured: Hello.")
        self.assertEqual(list(self.tts.cache.iterdir()), [])

    def test_text_with_nothing_to_say_has_no_audio(self) -> None:
        self.assertEqual(say("---"), SpokenText(spoken="", audio=""))

    def test_a_failure_says_why_in_hermes_words_without_a_key(self) -> None:
        self.tts.error = "The voice refused key-123."
        for voice in (None, "of my own"):
            choose(voice)
            with self.subTest(voice=voice), self.assertRaises(HTTPException) as caught:
                _ = say("Hello.")
            self.assertEqual(caught.exception.detail, "The voice refused ***.")


class ChosenVoiceTest(SpeechCase):
    def test_each_profile_speaks_in_its_own_voice(self) -> None:
        choose("Aria", companion="default")
        choose("Ryan", companion="coder")
        self.assertEqual(heard("Hello", "default"), "default as Aria: Hello.")
        self.assertEqual(heard("Hello", "coder"), "coder as Ryan: Hello.")
        self.assertEqual(self.settings().voice, "Ryan")

    def test_with_none_chosen_it_uses_the_configured_one_again(self) -> None:
        choose("Ryan")
        choose("  ")
        self.assertEqual(heard("Hello"), "coder as configured: Hello.")
        self.assertIsNone(self.settings().voice)

    def test_it_does_not_change_hermes_config(self) -> None:
        self.configure("edge", edge={"voice": "configured", "speed": 2})
        choose("Ryan")
        _ = heard("Hello")
        self.assertEqual(
            self.tts.configs["coder"],
            {"provider": "edge", "edge": {"voice": "configured", "speed": 2}},
        )

    def test_another_provider_never_gets_the_voice_of_the_last_one(self) -> None:
        choose("Ryan", provider="edge")
        self.configure("elevenlabs", elevenlabs={"voice_id": "configured"})
        self.assertIsNone(self.settings().voice)
        self.assertEqual(heard("Hello"), "coder as configured: Hello.")

    def test_every_kind_of_provider_takes_it(self) -> None:
        command = {"say": {"command": "say -v {voice}", "voice": "configured"}}
        for provider in ("edge", "elevenlabs", "parrot", "say", "unheard-of"):
            self.configure(provider, providers=command)
            choose("mine", provider=provider)
            with self.subTest(provider=provider):
                self.assertIsNone(self.settings().refusal)
                self.assertEqual(heard("Hello"), "coder as mine: Hello.")

    def test_a_provider_with_no_voice_to_choose_says_so_and_still_speaks(self) -> None:
        fixed = {"fixed": {"command": "say", "voice": "configured"}}
        for provider in ("neutts", "fixed"):
            self.configure(provider, providers=fixed, neutts={"voice": "configured"})
            choose("mine", provider=provider)
            with self.subTest(provider=provider):
                self.assertIsNotNone(self.settings().refusal)
                self.assertEqual(heard("Hello"), "coder as configured: Hello.")

    def test_a_long_text_is_said_whole(self) -> None:
        self.tts.limit = 3
        choose("Ryan")
        self.assertEqual(heard("Hello"), "coder as Ryan: Hel.coder as Ryan: lo.")


class ChangedHermesTest(SpeechCase):
    """Hermes promises nothing of the helpers a voice goes through."""

    def assert_falls_back(self, speaker: str = "coder") -> None:
        with self.assertLogs("companions_backend"):
            self.assertIsNotNone(self.settings().refusal)
            self.assertEqual(heard("Hello"), f"{speaker} as configured: Hello.")
            self.assertEqual(list_voices("coder"), [])

    def test_with_a_helper_missing_it_speaks_in_the_configured_voice(self) -> None:
        choose("Ryan")
        for name in [
            "_load_tts_config",
            "_get_provider",
            "_resolve_command_provider_config",
            "_resolve_max_text_length",
            "_split_text_for_tts",
            "_text_to_speech_single",
        ]:
            with (
                self.subTest(name=name),
                mock.patch.dict(sys.modules["tools.tts_tool"].__dict__),
            ):
                delattr(sys.modules["tools.tts_tool"], name)
                self.assert_falls_back()

    def test_with_a_helpers_signature_changed_too(self) -> None:
        choose("Ryan")
        with mock.patch("tools.tts_tool._text_to_speech_single", without_keys):
            self.assert_falls_back()

    def test_without_the_profiles_scope_it_speaks_as_the_launch_profile(self) -> None:
        choose("Ryan")
        delattr(sys.modules["hermes_cli.web_server_profiles"], "_config_profile_scope")
        self.assert_falls_back(speaker="launch")


class VoiceListTest(SpeechCase):
    def listed(self) -> list[tuple[str, str]]:
        return [(voice.id, voice.label) for voice in list_voices("coder")]

    def test_it_lists_what_the_provider_can_list(self) -> None:
        for provider, voices in {
            "edge": [("en-GB-Ryan", "Ryan, English")],
            "elevenlabs": [("a1", "Ann"), ("b2", "b2")],
            "parrot": [("polly", "Polly"), ("jack", "jack")],
            "neutts": [],
            "openai": [],
        }.items():
            self.configure(provider)
            with self.subTest(provider=provider):
                self.assertEqual(self.listed(), voices)

    def test_a_list_that_fails_leaves_the_voice_to_be_typed(self) -> None:
        self.tts.error = "Offline."
        with self.assertLogs("companions_backend"):
            self.assertEqual(self.listed(), [])
        self.assertIsNone(self.settings().refusal)
