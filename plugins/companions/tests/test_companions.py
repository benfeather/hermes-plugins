import unittest
from io import BytesIO
from pathlib import Path
from typing import override

from companions_backend.companion_routes import (
    read_companion,
    read_file,
    reset_file,
    router,
    upload_avatar,
    upload_backdrop,
)
from fastapi import HTTPException
from fastapi.routing import APIRoute
from hermes_modules import HermesHomes, hermes_homes
from made_up_files import PNG, vrm0, vrm1


class CompanionsTest(unittest.TestCase):
    homes: HermesHomes = HermesHomes(Path())

    @override
    def setUp(self) -> None:
        self.homes = self.enterContext(hermes_homes())

    def on_disk(self) -> list[bytes]:
        folder = self.homes.root / "plugin-data" / "companions" / "files"
        return [path.read_bytes() for path in folder.glob("*")]

    def avatar(self, profile: str) -> bytes | None:
        """The avatar the page would load for the profile, or None for the default one."""
        found = read_companion(profile).avatar
        if found is None:
            return None
        return Path(read_file(found.path.removeprefix("/files/")).path).read_bytes()

    def test_a_profile_starts_with_the_defaults(self) -> None:
        companion = read_companion("default")
        self.assertIsNone(companion.avatar)
        self.assertIsNone(companion.backdrop)

    def test_an_uploaded_avatar_belongs_to_its_profile_only(self) -> None:
        for file in (vrm1({"name": "Mio"}), vrm0({"title": "Mio"})):
            uploaded = upload_avatar("coder", file)
            assert uploaded.avatar
            self.assertEqual(uploaded.avatar.details.name, "Mio")
            self.assertEqual(self.avatar("coder"), file.getvalue())
            self.assertIsNone(self.avatar("default"))

    def test_it_is_the_same_whichever_profile_hermes_runs_as(self) -> None:
        _ = upload_avatar("coder", vrm1())
        self.homes.home = self.homes.root
        self.assertEqual(self.avatar("coder"), vrm1().getvalue())

    def test_a_replaced_avatar_leaves_the_disk_and_its_path(self) -> None:
        first = upload_avatar("default", vrm1({"name": "first"})).avatar
        second = upload_avatar("default", vrm1({"name": "second"})).avatar
        assert first
        assert second
        self.assertNotEqual(first.path, second.path)
        self.assertEqual(self.on_disk(), [vrm1({"name": "second"}).getvalue()])

    def test_a_backdrop_is_served_as_the_image_it_is(self) -> None:
        backdrop = upload_backdrop("default", BytesIO(PNG)).backdrop
        assert backdrop
        served = read_file(backdrop.path.removeprefix("/files/"))
        self.assertEqual(served.media_type, "image/png")
        self.assertEqual(Path(served.path).read_bytes(), PNG)

    def test_a_reset_deletes_that_file_and_keeps_the_rest(self) -> None:
        _ = upload_avatar("default", vrm1())
        _ = upload_backdrop("default", BytesIO(PNG))
        _ = upload_avatar("coder", vrm0())
        companion = reset_file("default", "avatar")
        self.assertIsNone(companion.avatar)
        self.assertIsNotNone(companion.backdrop)
        self.assertCountEqual(self.on_disk(), [PNG, vrm0().getvalue()])
        self.assertIsNone(reset_file("default", "avatar").avatar)

    def test_a_refused_file_says_why_and_changes_nothing(self) -> None:
        _ = upload_avatar("default", vrm1())
        for upload in (upload_avatar, upload_backdrop):
            with self.assertRaises(HTTPException) as raised:
                _ = upload("default", BytesIO(b"text"))
            self.assertEqual(raised.exception.status_code, 422)
            self.assertRegex(raised.exception.detail, "This file is not a")
        self.assertEqual(self.on_disk(), [vrm1().getvalue()])

    def test_a_file_that_stops_reading_leaves_nothing_on_disk(self) -> None:
        class Broken(BytesIO):
            reads: int = 0

            @override
            def read(self, size: int | None = -1, /) -> bytes:
                self.reads += 1
                if self.reads > 1:
                    raise OSError
                return super().read(size)

        with self.assertRaises(OSError):
            _ = upload_backdrop("default", Broken(PNG))
        self.assertEqual(self.on_disk(), [])
        self.assertIsNone(read_companion("default").backdrop)

    def test_serves_no_file_but_an_uploaded_one(self) -> None:
        for name in ("gone", "../data.db"):
            with self.subTest(name=name), self.assertRaises(HTTPException) as raised:
                _ = read_file(name)
            self.assertEqual(raised.exception.status_code, 404)

    def test_no_route_takes_the_name_hermes_reads_its_own_profile_from(self) -> None:
        for route in router.routes:
            assert isinstance(route, APIRoute)
            params = [*route.dependant.path_params, *route.dependant.query_params]
            self.assertNotIn("profile", [param.name for param in params])
