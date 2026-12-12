import json
import tempfile
import unittest
from pathlib import Path
from typing import override

from honcho_browser.config import Workspace, workspaces


class ConfigTest(unittest.TestCase):
    home: Path = Path()

    @override
    def setUp(self) -> None:
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.home = Path(directory.name)

    def write(self, profile: str | None, file: object) -> None:
        home = self.home if profile is None else self.home / "profiles" / profile
        home.mkdir(parents=True, exist_ok=True)
        _ = (home / "honcho.json").write_text(json.dumps(file))

    def write_env(self, profile: str | None, text: str) -> None:
        home = self.home if profile is None else self.home / "profiles" / profile
        home.mkdir(parents=True, exist_ok=True)
        _ = (home / ".env").write_text(text)

    def resolve(self, **env: str) -> list[Workspace]:
        return workspaces({"HERMES_HOME": str(self.home)} | env)

    def only(self, **env: str) -> Workspace:
        [workspace] = self.resolve(**env)
        return workspace

    def test_reads_each_profile_from_its_own_host_block(self) -> None:
        self.write(
            None, {"hosts": {"hermes": {"baseUrl": "http://a", "workspace": "one"}}}
        )
        self.write(
            "coder",
            {"hosts": {"hermes_coder": {"baseUrl": "http://b", "peerName": "sam"}}},
        )
        first, second = self.resolve()
        self.assertEqual(
            (first.label, first.name, first.base_url), ("default", "one", "http://a")
        )
        self.assertEqual((second.label, second.name), ("coder", "hermes_coder"))
        self.assertEqual(second.default_peer, "sam")

    def test_the_host_override_names_the_default_profiles_block(self) -> None:
        self.write(None, {"hosts": {"mine": {"baseUrl": "http://a"}, "hermes": {}}})
        self.assertEqual(self.only(HERMES_HONCHO_HOST="mine").name, "mine")

    def test_sanitises_a_profile_name_into_its_host_key(self) -> None:
        self.write("my.agent", {"hosts": {"hermes_my_agent": {"baseUrl": "http://a"}}})
        self.assertEqual(self.only().label, "my.agent")

    def test_falls_back_to_the_environment_then_honchos_cloud(self) -> None:
        self.write(None, {"hosts": {"hermes": {}}})
        cloud = self.only()
        self.assertEqual(
            (cloud.base_url, cloud.api_key), ("https://api.honcho.dev", None)
        )
        honcho_url = self.only(HONCHO_URL="http://url", HONCHO_API_KEY="k")
        self.assertEqual((honcho_url.base_url, honcho_url.api_key), ("http://url", "k"))
        base_url = self.only(HONCHO_URL="http://url", HONCHO_BASE_URL="http://base")
        self.assertEqual(base_url.base_url, "http://base")

    def test_the_host_block_wins_over_the_environment(self) -> None:
        self.write(
            None, {"hosts": {"hermes": {"baseUrl": "http://block", "apiKey": "block"}}}
        )
        workspace = self.only(HONCHO_BASE_URL="http://env", HONCHO_API_KEY="env")
        self.assertEqual(
            (workspace.base_url, workspace.api_key), ("http://block", "block")
        )

    def test_strips_a_trailing_v3_from_the_server(self) -> None:
        self.write(None, {"hosts": {"hermes": {"baseUrl": "http://a:8000/v3/"}}})
        self.assertEqual(self.only().base_url, "http://a:8000")

    def test_merges_profiles_on_one_server_and_workspace(self) -> None:
        block = {"baseUrl": "http://a", "workspace": "shared", "peerName": "sam"}
        self.write(None, {"hosts": {"hermes": block}})
        self.write("coder", {"hosts": {"hermes_coder": block | {"apiKey": "k"}}})
        self.write(
            "other", {"hosts": {"hermes_other": block | {"workspace": "elsewhere"}}}
        )
        merged, other = self.resolve()
        self.assertEqual(
            (merged.label, merged.api_key, merged.default_peer),
            ("default, coder", "k", "sam"),
        )
        self.assertEqual(other.label, "other")
        self.assertNotEqual(merged.key, other.key)

    def test_keys_are_opaque_and_stable(self) -> None:
        self.write(
            None,
            {"hosts": {"hermes": {"baseUrl": "http://secret-host", "apiKey": "k"}}},
        )
        key = self.only().key
        self.assertNotIn("secret-host", key)
        self.assertEqual(self.only().key, key)

    def test_rereads_the_files_on_every_call(self) -> None:
        self.write(None, {"hosts": {"hermes": {"workspace": "before"}}})
        self.assertEqual(self.only().name, "before")
        self.write(None, {"hosts": {"hermes": {"workspace": "after"}}})
        self.assertEqual(self.only().name, "after")

    def test_skips_profiles_without_a_usable_host_block(self) -> None:
        self.write("other-host", {"hosts": {"hermes": {"baseUrl": "http://a"}}})
        self.write("malformed", {"hosts": []})
        malformed = self.home / "profiles" / "broken"
        malformed.mkdir(parents=True)
        _ = (malformed / "honcho.json").write_text("{")
        (self.home / "profiles" / "no-config").mkdir()
        self.assertEqual(self.resolve(), [])

    def test_reads_each_profiles_environment_from_its_own_env_file(self) -> None:
        self.write(None, {"hosts": {"hermes": {}}})
        self.write("coder", {"hosts": {"hermes_coder": {}}})
        self.write_env(None, "HONCHO_BASE_URL=http://default\nHONCHO_API_KEY=d\n")
        self.write_env(
            "coder",
            "# comment\nexport HONCHO_URL=\"http://coder\"\nHONCHO_API_KEY='c'\n",
        )
        default, coder = self.resolve()
        self.assertEqual((default.base_url, default.api_key), ("http://default", "d"))
        self.assertEqual((coder.base_url, coder.api_key), ("http://coder", "c"))

    def test_the_process_environment_reaches_only_the_default_profile(self) -> None:
        self.write(None, {"hosts": {"hermes": {}}})
        self.write("coder", {"hosts": {"hermes_coder": {}, "mine": {}}})
        default, coder = self.resolve(
            HONCHO_BASE_URL="http://env", HONCHO_API_KEY="k", HERMES_HONCHO_HOST="mine"
        )
        self.assertEqual(default.base_url, "http://env")
        self.assertEqual(
            (coder.name, coder.base_url, coder.api_key),
            ("hermes_coder", "https://api.honcho.dev", None),
        )

    def test_a_profiles_env_file_names_its_host_block(self) -> None:
        self.write("coder", {"hosts": {"mine": {"workspace": "chosen"}}})
        self.write_env("coder", "HERMES_HONCHO_HOST=mine\n")
        self.assertEqual(self.only().name, "chosen")

    def test_default_host_names_only_the_default_profiles_block(self) -> None:
        self.write(None, {"defaultHost": "main", "hosts": {"main": {}, "hermes": {}}})
        self.write("coder", {"defaultHost": "main", "hosts": {"hermes_coder": {}}})
        default, coder = self.resolve()
        self.assertEqual((default.name, coder.name), ("main", "hermes_coder"))

    def test_the_host_override_wins_over_default_host(self) -> None:
        self.write(None, {"defaultHost": "main", "hosts": {"main": {}, "mine": {}}})
        self.assertEqual(self.only(HERMES_HONCHO_HOST="mine").name, "mine")

    def test_falls_back_to_a_legacy_dotted_host_block(self) -> None:
        self.write("coder", {"hosts": {"hermes.coder": {"workspace": "legacy"}}})
        self.assertEqual(self.only().name, "legacy")

    def test_prefers_the_current_host_block_over_the_legacy_one(self) -> None:
        self.write(
            "coder",
            {
                "hosts": {
                    "hermes_coder": {"workspace": "current"},
                    "hermes.coder": {"workspace": "legacy"},
                }
            },
        )
        self.assertEqual(self.only().name, "current")

    def test_keeps_a_profile_configured_only_through_its_environment(self) -> None:
        self.write_env("coder", "HONCHO_BASE_URL=http://coder\n")
        self.write_env("keyed", "HONCHO_API_KEY=k\n")
        (self.home / "profiles" / "bare").mkdir(parents=True)
        self.write_env("bare", "OTHER=1\n")
        coder, keyed = self.resolve()
        self.assertEqual(
            (coder.label, coder.name, coder.base_url),
            ("coder", "hermes_coder", "http://coder"),
        )
        self.assertEqual(
            (keyed.label, keyed.base_url, keyed.api_key),
            ("keyed", "https://api.honcho.dev", "k"),
        )


if __name__ == "__main__":
    _ = unittest.main()
