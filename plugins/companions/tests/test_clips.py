import unittest
from io import BytesIO
from pathlib import Path
from typing import override

from companions_backend.clip_routes import (
    ClipUse,
    UploadedClip,
    change_clip,
    delete_clip,
    read_clip_file,
    read_clips,
    router,
    upload_clip,
)
from fastapi import HTTPException
from fastapi.routing import APIRoute
from hermes_modules import HermesHomes, hermes_homes
from made_up_files import fbx, vrma


class ClipsTest(unittest.TestCase):
    homes: HermesHomes = HermesHomes(Path())

    @override
    def setUp(self) -> None:
        self.homes = self.enterContext(hermes_homes())

    def on_disk(self) -> list[bytes]:
        folder = self.homes.root / "plugin-data" / "companions" / "files"
        return [path.read_bytes() for path in folder.glob("*")]

    def served(self, clip: UploadedClip) -> bytes:
        name = clip.path.removeprefix("/clip-files/")
        return Path(read_clip_file(name).path).read_bytes()

    def uses(self, profile: str) -> list[str | None]:
        """What the profile's clips are used for: their states' and gestures' names."""
        return [clip.state or clip.gesture for clip in read_clips(profile)]

    def refused(self, status: int, message: str) -> "RefusedContext":
        return RefusedContext(self, status, message)

    def test_a_profile_starts_with_no_clip_of_its_own(self) -> None:
        self.assertEqual(read_clips("default"), [])

    def test_a_clip_assigned_to_a_state_is_its_profiles_only(self) -> None:
        file = vrma(name="calm")
        [clip] = upload_clip("coder", file, state="idle")
        self.assertEqual((clip.state, clip.gesture), ("idle", None))
        self.assertEqual(self.served(clip), file.getvalue())
        self.assertEqual(read_clips("default"), [])

    def test_the_clips_are_the_same_whichever_profile_hermes_runs_as(self) -> None:
        clips = upload_clip("coder", vrma(), gesture="nod")
        self.homes.home = self.homes.root
        self.assertEqual(read_clips("coder"), clips)

    def test_an_upload_to_a_state_replaces_the_clip_it_had(self) -> None:
        [first] = upload_clip("default", vrma(name="first"), state="idle")
        [second] = upload_clip("default", vrma(name="second"), state="idle")
        self.assertNotEqual(first.path, second.path)
        self.assertEqual(self.on_disk(), [vrma(name="second").getvalue()])

    def test_a_gesture_needs_a_name_of_lowercase_letters_digits_and_hyphens(
        self,
    ) -> None:
        for name in ("", "Nod", "nod twice", "nod_2", "nické", "nod\n", "../nod"):
            with self.subTest(name=name), self.refused(422, "lowercase"):
                _ = upload_clip("default", vrma(), gesture=name)
        self.assertEqual(self.on_disk(), [])
        _ = upload_clip("default", vrma(), gesture="nod-2")
        self.assertEqual(self.uses("default"), ["nod-2"])

    def test_a_gesture_name_is_unique_per_companion(self) -> None:
        [nod] = upload_clip("default", vrma(name="first"), gesture="nod")
        with self.refused(409, "nod"):
            _ = upload_clip("default", vrma(name="second"), gesture="nod")
        self.assertEqual(self.on_disk(), [vrma(name="first").getvalue()])
        _ = upload_clip("coder", vrma(), gesture="nod")
        _ = upload_clip("default", vrma(), gesture="wave")
        [wave] = [clip for clip in read_clips("default") if clip != nod]
        with self.refused(409, "nod"):
            _ = change_clip("default", wave.id, ClipUse(gesture="nod"))
        self.assertCountEqual(self.uses("default"), ["nod", "wave"])

    def test_a_clip_can_be_renamed_and_reassigned(self) -> None:
        [clip] = upload_clip("default", vrma(), gesture="nod")
        for use in (
            ClipUse(gesture="yes"),
            ClipUse(gesture="yes"),
            ClipUse(state="thinking"),
            ClipUse(state="talking"),
            ClipUse(gesture="nod"),
        ):
            [changed] = change_clip("default", clip.id, use)
            self.assertEqual(
                (changed.path, changed.state, changed.gesture),
                (clip.path, use.state, use.gesture),
            )

    def test_a_clip_never_takes_a_state_from_another(self) -> None:
        _ = upload_clip("default", vrma(), state="idle")
        _ = upload_clip("default", vrma(), gesture="nod")
        [nod] = [clip for clip in read_clips("default") if clip.gesture]
        with self.refused(409, "idle"):
            _ = change_clip("default", nod.id, ClipUse(state="idle"))
        self.assertCountEqual(self.uses("default"), ["idle", "nod"])

    def test_a_clip_has_one_use(self) -> None:
        for use in (ClipUse(), ClipUse(state="idle", gesture="nod")):
            with self.refused(422, "either"):
                _ = upload_clip("default", vrma(), state=use.state, gesture=use.gesture)

    def test_a_deleted_clip_leaves_the_disk_and_the_rest_stay(self) -> None:
        [idle] = upload_clip("default", vrma(name="calm"), state="idle")
        _ = upload_clip("default", vrma(name="nod"), gesture="nod")
        _ = delete_clip("default", idle.id)
        self.assertEqual(self.uses("default"), ["nod"])
        self.assertEqual(self.on_disk(), [vrma(name="nod").getvalue()])
        self.assertEqual(delete_clip("default", idle.id), read_clips("default"))
        with self.refused(404, "clip"):
            _ = read_clip_file(idle.id)

    def test_a_profile_reaches_its_own_clips_only(self) -> None:
        [clip] = upload_clip("default", vrma(), gesture="nod")
        _ = delete_clip("coder", clip.id)
        with self.refused(404, "clip"):
            _ = change_clip("coder", clip.id, ClipUse(gesture="yes"))
        self.assertEqual(read_clips("default"), [clip])

    def test_a_refused_file_says_why_and_changes_nothing(self) -> None:
        clips = upload_clip("default", vrma(), state="idle")
        with self.refused(422, "not a VRM animation"):
            _ = upload_clip("default", BytesIO(b"text"), state="idle")
        self.assertEqual(read_clips("default"), clips)
        self.assertEqual(self.on_disk(), [vrma().getvalue()])

    def test_a_mixamo_animation_is_a_clip_like_any_other(self) -> None:
        file = fbx()
        [idle] = upload_clip("default", file, state="idle")
        self.assertEqual(self.served(idle), file.getvalue())
        _ = upload_clip("default", fbx(), gesture="wave")
        self.assertCountEqual(self.uses("default"), ["idle", "wave"])

    def test_an_fbx_from_elsewhere_is_refused_and_changes_nothing(self) -> None:
        with self.refused(422, "Mixamo"):
            _ = upload_clip("default", fbx([("Model", "Bip001")]), gesture="wave")
        self.assertEqual(self.on_disk(), [])

    def test_no_route_takes_the_name_hermes_reads_its_own_profile_from(self) -> None:
        for route in router.routes:
            assert isinstance(route, APIRoute)
            params = [*route.dependant.path_params, *route.dependant.query_params]
            self.assertNotIn("profile", [param.name for param in params])


class RefusedContext:
    """Expects a call to be refused with a status, and with a message that holds some words."""

    def __init__(self, test: unittest.TestCase, status: int, message: str) -> None:
        self.test: unittest.TestCase = test
        self.status: int = status
        self.message: str = message

    def __enter__(self) -> None:
        return

    def __exit__(self, _: object, error: object, trace: object) -> bool:
        self.test.assertIsInstance(error, HTTPException)
        assert isinstance(error, HTTPException)
        self.test.assertEqual(error.status_code, self.status)
        self.test.assertIn(self.message, error.detail)
        return True
