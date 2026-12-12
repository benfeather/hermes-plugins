import json
import os
import subprocess
import tempfile
import unittest
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path
from typing import ClassVar, cast, override
from unittest import mock

import plugin_api as api
from fastapi import HTTPException
from fastapi.responses import JSONResponse


def body(response: JSONResponse) -> dict[str, object]:
    return cast("dict[str, object]", json.loads(bytes(response.body)))


def make_wiki(root: Path) -> None:
    def git(*args: str) -> None:
        _ = subprocess.run(["git", "-C", str(root), *args], check=True)

    root.mkdir()
    git("init", "--quiet")
    (root / "topics").mkdir()
    (root / ".obsidian").mkdir()
    _ = (root / "index.md").write_text("# Wiki\n")
    _ = (root / "topics" / "Topic one.md").write_text("# Topic one\n")
    _ = (root / ".obsidian" / "hidden.md").write_text("hidden\n")
    _ = (root / "notes.txt").write_text("not Markdown\n")
    (root / "linked.md").symlink_to("/etc/hostname")
    git("add", ".")
    git(
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.com",
        "-c",
        "commit.gpgsign=false",
        "commit",
        "-qm",
        "Wiki",
    )
    _ = (root / "index.md").write_text("Draft\n")
    _ = (root / "draft.md").write_text("Draft\n")


class PluginApiTest(unittest.TestCase):
    home: ClassVar[Path]
    directory: ClassVar[tempfile.TemporaryDirectory[str]]

    @override
    @classmethod
    def setUpClass(cls) -> None:
        cls.directory = tempfile.TemporaryDirectory()
        cls.home = Path(cls.directory.name)
        make_wiki(cls.home / "wiki")

    @override
    @classmethod
    def tearDownClass(cls) -> None:
        cls.directory.cleanup()

    @contextmanager
    def environment(self, **variables: str) -> Generator[None]:
        isolated = {"PATH": os.environ["PATH"], "HOME": str(self.home)}
        with mock.patch.dict(os.environ, isolated | variables, clear=True):
            yield

    def test_lists_and_reads_only_committed_markdown(self) -> None:
        with self.environment(WIKI_PATH=str(self.home / "wiki")):
            self.assertEqual(
                body(api.list_files())["files"], ["index.md", "topics/Topic one.md"]
            )
            self.assertEqual(body(api.read_file("index.md"))["markdown"], "# Wiki\n")

    def test_falls_back_to_the_home_wiki_without_wiki_path(self) -> None:
        with self.environment():
            self.assertEqual(
                body(api.read_file("topics/Topic one.md"))["markdown"], "# Topic one\n"
            )

    def test_refuses_paths_outside_the_committed_notes(self) -> None:
        with self.environment():
            for path in [
                "",
                "../index.md",
                "topics/../index.md",
                "draft.md",
                "linked.md",
                ".obsidian/hidden.md",
            ]:
                with (
                    self.subTest(path=path),
                    self.assertRaises(HTTPException) as raised,
                ):
                    _ = api.read_file(path)
                self.assertEqual(raised.exception.status_code, 404)

    def setup(self, wiki: Path) -> dict[str, object]:
        with self.environment(WIKI_PATH=str(wiki)):
            response = body(api.list_files())
        self.assertNotIn("files", response)
        setup = cast("dict[str, object]", response["setup"])
        self.assertEqual(setup["path"], str(wiki))
        return setup

    def test_explains_how_to_set_up_a_missing_wiki(self) -> None:
        missing = self.home / "no such wiki"
        setup = self.setup(missing)
        self.assertEqual(setup["state"], "missing")
        self.assertIn("git clone <your wiki's URL> '" + str(missing) + "'", str(setup))
        self.assertIn("WIKI_PATH", str(setup))

    def test_names_the_home_wiki_when_wiki_path_is_unset(self) -> None:
        home = self.home / "elsewhere"
        with self.environment(HOME=str(home)):
            setup = cast("dict[str, object]", body(api.list_files())["setup"])
        self.assertEqual(setup["path"], str(home / "wiki"))

    def test_explains_that_the_wiki_must_be_a_git_checkout(self) -> None:
        folder = self.home / "plain folder"
        folder.mkdir(exist_ok=True)
        self.assertEqual(self.setup(folder)["state"], "not-git")

    def test_explains_how_to_commit_the_first_notes(self) -> None:
        empty = self.home / "empty"
        if not empty.exists():
            _ = subprocess.run(["git", "init", "--quiet", str(empty)], check=True)
        self.assertEqual(self.setup(empty)["state"], "no-commits")

    def test_reports_a_git_failure_with_the_path(self) -> None:
        broken = self.home / "broken"
        (broken / ".git").mkdir(parents=True, exist_ok=True)
        self.assertEqual(self.setup(broken)["state"], "git-error")


if __name__ == "__main__":
    _ = unittest.main()
