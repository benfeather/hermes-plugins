#!/usr/bin/env python3
"""install-scan.py: fails when a file of a plugin holds what the security scan of `hermes plugins install`
rates high or critical by its bytes, its name or its link, since the install then asks to confirm or refuses.

It restates those rules of Hermes 1.1.1 (tools/skills_guard.py and hermes_cli/plugins_install_scan.py),
so it runs without Hermes. It does not restate the scan's list of suspicious phrases and commands:
.agents/probes/hermes-install.sh runs the real install, with every rule, in Hermes' image.
"""

import io
import re
import subprocess
import sys
import tokenize
from collections.abc import Iterator
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

SCANNED_AS_TEXT = frozenset(
    [
        ".md",
        ".txt",
        ".py",
        ".sh",
        ".bash",
        ".js",
        ".ts",
        ".rb",
        ".yaml",
        ".yml",
        ".json",
        ".toml",
        ".cfg",
        ".ini",
        ".conf",
        ".html",
        ".css",
        ".xml",
        ".tex",
        ".r",
        ".jl",
        ".pl",
        ".php",
    ]
)
UNSCANNABLE = frozenset(
    [
        ".exe",
        ".dll",
        ".so",
        ".dylib",
        ".bin",
        ".dat",
        ".com",
        ".msi",
        ".dmg",
        ".app",
        ".deb",
        ".rpm",
        ".pyc",
        ".pyo",
    ]
)
MAY_PAD = frozenset([".md", ".txt", ".html", ".xml", ".tex", ".css"])
INVISIBLE = re.compile(
    "[\u200b-\u200d\u2060\u2062-\u2064\ufeff\u202a-\u202e\u2066-\u2069]"
)
PADDED_CODE = re.compile(
    r"(?<![ \t])[ \t]{200,}(?=\S[^\n]{39})[^\n]*?[A-Za-z_$][\w$]{2,}"
)


def plugin_files() -> list[Path]:
    """Lists the files that an install of this checkout would copy, once they are committed."""
    listed = subprocess.run(
        [
            "git",
            "ls-files",
            "-z",
            "--cached",
            "--others",
            "--exclude-standard",
            "plugins",
        ],
        cwd=ROOT,
        capture_output=True,
        check=True,
        text=True,
    ).stdout
    paths = (ROOT / name for name in sorted(set(listed.split("\0"))) if name)
    return [path for path in paths if path.is_symlink() or path.is_file()]


def declares_other_encoding(data: bytes) -> bool:
    """Tells whether Python would read the source as anything but UTF-8."""
    try:
        encoding, _ = tokenize.detect_encoding(io.BytesIO(data).readline)
    except SyntaxError:
        return False
    return encoding not in {"utf-8", "utf-8-sig"}


def text_findings(data: bytes, suffix: str) -> Iterator[tuple[int, str]]:
    """Yields the line and the reason of each finding in a file that the scan reads as text."""
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError as error:
        yield data[: error.start].count(b"\n") + 1, "bytes that are not UTF-8"
        return
    if suffix == ".py" and declares_other_encoding(data):
        yield 1, "a source encoding other than UTF-8"
    for number, line in enumerate(text.split("\n"), start=1):
        if "\0" in line:
            yield number, "a NUL byte"
        if invisible := INVISIBLE.search(line):
            yield (
                number,
                f"an invisible character, U+{ord(invisible[0]):04X}: write it as an escape",
            )


def padding_findings(data: bytes) -> Iterator[tuple[int, str]]:
    """Yields the line of each piece of code that a long run of blanks pushes out of sight."""
    text = data.decode("utf-8-sig", errors="replace")
    for number, line in enumerate(text.split("\n"), start=1):
        if PADDED_CODE.search(line):
            yield number, "code after 200 or more blanks"


def file_findings(path: Path) -> Iterator[tuple[int, str]]:
    """Yields the line, or 0 for the whole file, and the reason of each finding in a file."""
    suffix = path.suffix.lower()
    if path.is_symlink():
        plugin = ROOT / "plugins" / path.relative_to(ROOT / "plugins").parts[0]
        if not path.resolve().is_relative_to(plugin):
            yield 0, "a symlink out of the plugin"
        return
    if suffix in UNSCANNABLE:
        yield 0, f"a {suffix} file, which the scan cannot read"
    data = path.read_bytes()
    is_text = suffix in SCANNED_AS_TEXT
    if is_text:
        yield from text_findings(data, suffix)
    if suffix not in MAY_PAD and (is_text or b"\0" not in data[:8192]):
        yield from padding_findings(data)


def main() -> int:
    """Prints each finding, and returns 1 when there is one."""
    files = plugin_files()
    if not files:
        print("install-scan: found no plugin files to check", file=sys.stderr)
        return 1
    found = False
    for path in files:
        for line, reason in file_findings(path):
            found = True
            print(
                f"install-scan: {path.relative_to(ROOT)}:{line}: {reason}",
                file=sys.stderr,
            )
    return int(found)


if __name__ == "__main__":
    sys.exit(main())
