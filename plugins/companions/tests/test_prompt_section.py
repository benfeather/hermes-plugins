import importlib.util
import re
import shutil
import sys
import tempfile
import unittest
from collections.abc import Callable, Generator, Mapping
from contextlib import contextmanager
from io import BytesIO
from pathlib import Path
from typing import cast, override
from unittest import mock

from companions_backend.clips import clips_of, remove_clip, store_clip
from companions_backend.markers import without_markers
from companions_backend.prompt_section import (
    SPOKEN_STYLE,
    gesture_text,
    section_text,
)
from companions_backend.routes import CurrentSession, write_current_session
from companions_backend.speech_settings_routes import (
    SpokenStyle,
    read_spoken_style,
    write_spoken_style,
)
from companions_backend.storage import MIGRATIONS, database
from hermes_modules import hermes_homes

PLUGIN = Path(__file__).parent.parent

type Section = Callable[[Mapping[str, str]], str]
type Register = Callable[[Context], None]


def start_companion(session_id: str, profile: str = "coder") -> None:
    """As the page does, before the session's first message."""
    _ = write_current_session(profile, CurrentSession(session_id=session_id))


def switch(on: bool, profile: str = "coder") -> None:
    _ = write_spoken_style(profile, SpokenStyle(on=on))


def add_clip(name: str, profile: str = "coder") -> None:
    store_clip(profile, BytesIO(b"a clip"), None, name)


def gestures_in(section: str) -> set[str]:
    return set(re.findall(r"\[gesture:([^\]]*)\]", section))


def nothing(_: object) -> str:
    return ""


class Context:
    """What Hermes hands the plugin. It keeps the section that was registered."""

    section: Section | None = None

    def register_system_prompt_section(self, id: str, content: Section) -> None:
        assert id
        self.section = content

    def register_hook(self, hook_name: str, callback: object) -> None:
        assert hook_name and callback

    def register_middleware(self, kind: str, callback: object) -> None:
        assert kind and callback


@contextmanager
def registered_section() -> Generator[Section]:
    """Load the plugin as Hermes does, and take what it registers."""
    spec = importlib.util.spec_from_file_location(
        "companions_plugin",
        PLUGIN / "__init__.py",
        submodule_search_locations=[str(PLUGIN)],
    )
    assert spec is not None and spec.loader is not None
    plugin = importlib.util.module_from_spec(spec)
    context = Context()
    with mock.patch.dict(sys.modules, {"companions_plugin": plugin}):
        spec.loader.exec_module(plugin)
        cast("Register", plugin.__dict__["register"])(context)
        assert context.section is not None
        yield context.section


class PromptSectionTest(unittest.TestCase):
    render: Section = staticmethod(nothing)

    @override
    def setUp(self) -> None:
        _ = self.enterContext(hermes_homes())
        self.render = self.enterContext(registered_section())

    def prompt(
        self, session_id: str, conversation_id: str = "", platform: str = "tui"
    ) -> str:
        return self.render(
            {
                "session_id": session_id,
                "conversation_id": conversation_id or session_id,
                "platform": platform,
            }
        )

    def test_a_new_companion_session_is_told_of_its_face_whatever_the_switch(
        self,
    ) -> None:
        for on in (False, True):
            switch(on)
            start_companion(f"companion {on}")
            with self.subTest(on=on):
                self.assertIn("[face:happy]", self.prompt(f"companion {on}"))

    def test_a_new_companion_session_has_it_with_the_switch_on(self) -> None:
        switch(True)
        start_companion("companion")
        self.assertIn(SPOKEN_STYLE, self.prompt("companion"))

    def test_it_lists_the_companions_own_gestures_beside_the_default_ones(self) -> None:
        start_companion("before")
        defaults = gestures_in(self.prompt("before"))
        self.assertEqual(defaults, {"nod", "shake-head"})
        add_clip("wave")
        add_clip("bow", "default")
        store_clip("coder", BytesIO(b"a clip"), "idle", None)
        start_companion("after")
        self.assertEqual(gestures_in(self.prompt("after")), defaults | {"wave"})
        self.assertEqual(gestures_in(self.prompt("before")), defaults)

    def test_a_gesture_that_is_deleted_is_offered_no_more(self) -> None:
        add_clip("wave")
        add_clip("nod")
        for clip in clips_of("coder"):
            remove_clip("coder", clip.file)
        start_companion("companion")
        self.assertEqual(gestures_in(self.prompt("companion")), {"nod", "shake-head"})

    def test_none_has_it_with_the_switch_off(self) -> None:
        self.assertFalse(read_spoken_style("coder").on)
        start_companion("never on")
        self.assertNotIn(SPOKEN_STYLE, self.prompt("never on"))
        switch(True)
        switch(False)
        start_companion("off again")
        self.assertNotIn(SPOKEN_STYLE, self.prompt("off again"))

    def test_each_profile_has_its_own_switch(self) -> None:
        switch(True, "coder")
        start_companion("of default", "default")
        self.assertNotIn(SPOKEN_STYLE, self.prompt("of default"))

    def test_a_normal_chat_never_has_it(self) -> None:
        start_companion("companion")
        for on in (False, True):
            switch(on, "default")
            switch(on, "coder")
            with self.subTest(on=on):
                self.assertEqual(self.prompt(f"normal {on}"), "")

    def test_a_subagent_never_has_it(self) -> None:
        for on in (False, True):
            switch(on)
            start_companion(f"companion {on}")
            _ = self.prompt(f"companion {on}")
            with self.subTest(on=on):
                self.assertEqual(
                    self.prompt(f"child {on}", f"companion {on}", "subagent"), ""
                )

    def test_a_session_keeps_what_it_started_with(self) -> None:
        """Hermes renders the section again after it compresses a conversation."""
        for on in (False, True):
            switch(on)
            start_companion(f"companion {on}")
            first = self.prompt(f"companion {on}")
            switch(not on)
            start_companion("a newer one")
            with self.subTest(on=on):
                self.assertEqual(self.prompt(f"companion {on}"), first)
                self.assertEqual(self.prompt("compressed", f"companion {on}"), first)

    def test_a_session_from_before_the_plugin_had_sections_never_gains_one(
        self,
    ) -> None:
        with tempfile.TemporaryDirectory() as folder:
            for name in ("0001_create_current_session", "0002_create_companion_file"):
                _ = shutil.copy(MIGRATIONS / f"{name}.sql", folder)
            with database(Path(folder)) as db:
                _ = db.execute("INSERT INTO current_session VALUES ('coder', 'old')")
        switch(True)
        self.assertEqual(self.prompt("old"), "")


def greeting(profile: str) -> str | None:
    return f"Hello, {profile}." if profile == "coder" else None


def farewell(_: str) -> str | None:
    return "Goodbye."


class SectionTextTest(unittest.TestCase):
    def test_it_joins_the_parts_a_profile_has(self) -> None:
        parts = [greeting, farewell]
        self.assertEqual(section_text("coder", parts), "Hello, coder.\n\nGoodbye.")
        self.assertEqual(section_text("default", parts), "Goodbye.")
        self.assertEqual(section_text("default", [greeting]), "")


class GestureTextTest(unittest.TestCase):
    def test_there_is_none_without_gestures(self) -> None:
        self.assertIsNone(gesture_text([]))

    def test_every_name_it_offers_is_one_the_page_takes_out(self) -> None:
        self.assertIsNone(gesture_text(["a" * 100]))
        text = gesture_text(["nod", "a" * 100])
        assert text is not None
        self.assertEqual(gestures_in(text), {"nod"})
        self.assertNotIn("[gesture:", without_markers(text))
