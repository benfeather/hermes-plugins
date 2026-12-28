#!/usr/bin/env python3
"""third-party-licenses.py METAFILE OUT: writes to OUT the licence notices of the third-party code in the
bundle that METAFILE, from `bun build --metafile`, describes. Writes no file when there is no such code.

Third-party code is a package under node_modules, a library that a package copies into a `libs` folder,
or code vendored into a folder under `src` that holds its own LICENSE file.
"""

import json
import re
import sys
from collections.abc import Iterator
from pathlib import Path
from typing import TypedDict, cast

ROOT = Path(__file__).resolve().parent.parent
LICENCE_NAMES = ("LICENSE*", "LICENCE*", "COPYING*")


class Input(TypedDict):
    bytesInOutput: int


class Output(TypedDict):
    inputs: dict[str, Input]


class Metafile(TypedDict):
    outputs: dict[str, Output]


class Manifest(TypedDict):
    name: str
    version: str


def licence_texts(folder: Path) -> list[str]:
    """Reads the licence files of a folder, without the differences in their line ends and padding."""
    files = sorted({file for name in LICENCE_NAMES for file in folder.glob(name)})
    return [
        "\n".join(
            line.rstrip() for line in file.read_text(encoding="utf-8-sig").splitlines()
        ).strip()
        for file in files
    ]


def block(title: str, folder: Path) -> tuple[str, str]:
    """Pairs a title with the licence of a folder, and stops the build when it has none."""
    texts = licence_texts(folder)
    if not texts:
        sys.exit(f"third-party-licenses: {title} is bundled but has no licence file")
    return title, "\n\n".join(texts)


def package_block(folder: Path, note: str = "") -> tuple[str, str]:
    """Builds the block of an installed package, titled with its name and version."""
    manifest = cast(Manifest, json.loads((folder / "package.json").read_bytes()))
    return block(f"{manifest['name']} {manifest['version']}{note}", folder)


def copied_block(file: Path, package: Path) -> tuple[str, str]:
    """Builds the block of a library that a package copies into its own `libs` folder.

    The package's licence does not cover it, so the licence comes from the installed package of the
    library at the version that the copy's header states.
    """
    library = file.name.split(".")[0]
    stated = re.search(r"\bversion v?(\d+\.\d+\.\d+)", file.read_text()[:1000])
    version = stated[1] if stated else "(no version in its header)"
    installed = (
        ROOT / "node_modules/.bun" / f"{library}@{version}" / "node_modules" / library
    )
    if not installed.is_dir():
        sys.exit(
            f"third-party-licenses: {file.relative_to(ROOT)} is a copy of {library} {version}, "
            + "which is not installed: add it as a devDependency to get its licence"
        )
    return package_block(installed, f", as copied into {package.name}")


def input_blocks(file: Path) -> Iterator[tuple[str, str]]:
    """Yields the blocks that one input of a bundle calls for."""
    parts = file.relative_to(ROOT).parts
    if "node_modules" in parts:
        start = len(parts) - parts[::-1].index("node_modules")
        length = 2 if parts[start].startswith("@") else 1
        package = ROOT.joinpath(*parts[: start + length])
        yield package_block(package)
        if "libs" in parts[start + length : -1]:
            yield copied_block(file, package)
        return
    for folder in file.parents:
        if "src" not in folder.relative_to(ROOT).parts:
            return
        if licence_texts(folder):
            yield block(f"Code vendored in {folder.relative_to(ROOT)}", folder)


def main() -> None:
    """Writes the notices of a bundle, or removes OUT when it needs none."""
    metafile, out = (Path(argument) for argument in sys.argv[1:])
    outputs = cast(Metafile, json.loads(metafile.read_bytes()))["outputs"]
    blocks = dict(
        found
        for output in outputs.values()
        for name, used in output["inputs"].items()
        if used["bytesInOutput"]
        for found in input_blocks(ROOT / name)
    )
    if not blocks:
        out.unlink(missing_ok=True)
        return
    rule = "=" * 78
    notices = "".join(
        f"\n{rule}\n{title}\n{rule}\n\n{text}\n"
        for title, text in sorted(blocks.items())
    )
    _ = out.write_text(
        "Licences of the third-party code in plugin.js, written by `bun run build`.\n"
        + notices
    )


if __name__ == "__main__":
    main()
