import json
import sys
import tempfile
import unittest
from base64 import b64decode
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path
from types import ModuleType
from typing import override
from unittest import mock

from companions_backend.speech_routes import SpeechRequest, SpokenText, speak_text
from fastapi import HTTPException


class HermesTts:
    """Hermes' TTS over a temporary audio cache. Its audio names the profile it spoke as."""

    def __init__(self, cache: Path) -> None:
        self.cache: Path = cache
        self.profile: str = "launch"
        self.error: str | None = None

    @contextmanager
    def scope(self, profile: str) -> Generator[None]:
        previous, self.profile = self.profile, profile
        try:
            yield
        finally:
            self.profile = previous

    def synthesize(self, text: str) -> str:
        if self.error is not None:
            return json.dumps({"success": False, "error": self.error})
        path = self.cache / "tts.mp3"
        _ = path.write_text(f"{self.profile}: {text}")
        return json.dumps(
            {"success": True, "file_path": str(path), "file_paths": [str(path)]}
        )

    def modules(self) -> dict[str, ModuleType]:
        members: dict[str, dict[str, object]] = {
            "agent": {},
            "agent.redact": {"redact_sensitive_text": without_keys},
            "hermes_cli": {},
            "hermes_cli.web_server_profiles": {"_config_profile_scope": self.scope},
            "speech": {},
            "speech.synthesis": {},
            "speech.synthesis.text_normalize": {"prepare_spoken_text": without_marks},
            "tools": {},
            "tools.tts_tool": {"text_to_speech_tool": self.synthesize},
        }
        modules = {name: ModuleType(name) for name in members}
        for name, module in modules.items():
            module.__dict__.update(members[name])
        return modules


def without_marks(text: str, max_chars: int | None) -> str:
    return text.strip("*-")[:max_chars]


def without_keys(text: str, *, force: bool) -> str:
    return text.replace("key-123", "***") if force else text


def say(text: str, companion: str = "coder") -> SpokenText:
    return speak_text(SpeechRequest(companion=companion, text=text))


class SpeechTest(unittest.TestCase):
    tts: HermesTts = HermesTts(Path())

    @override
    def setUp(self) -> None:
        self.tts = HermesTts(Path(self.enterContext(tempfile.TemporaryDirectory())))
        self.enterContext(mock.patch.dict(sys.modules, self.tts.modules()))

    def test_it_speaks_as_the_companions_profile_and_leaves_no_file(self) -> None:
        said = say("**Hello.**", companion="coder")
        self.assertEqual(said.spoken, "Hello.")
        self.assertEqual(b64decode(said.audio), b"coder: Hello.")
        self.assertEqual(list(self.tts.cache.iterdir()), [])

    def test_text_with_nothing_to_say_has_no_audio(self) -> None:
        self.assertEqual(say("---"), SpokenText(spoken="", audio=""))

    def test_a_failure_says_why_in_hermes_words_without_a_key(self) -> None:
        self.tts.error = "The voice refused key-123."
        with self.assertRaises(HTTPException) as caught:
            _ = say("Hello.")
        self.assertEqual(caught.exception.detail, "The voice refused ***.")
