import os
import subprocess
from pathlib import Path, PurePosixPath

from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse

router = APIRouter()
MAX_NOTE_BYTES = 20_000_000


def wiki_path() -> Path:
    """The wiki's checkout: `WIKI_PATH`, or `~/wiki` as Hermes' `llm-wiki` skill falls back to."""
    return Path(os.environ.get("WIKI_PATH") or Path.home() / "wiki")


def git(*args: str) -> bytes:
    try:
        return subprocess.run(
            [
                "git",
                "--no-replace-objects",
                "--git-dir",
                str(wiki_path() / ".git"),
                *args,
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            check=True,
            timeout=10,
        ).stdout
    except (OSError, subprocess.SubprocessError):
        raise HTTPException(503, "The wiki checkout is unavailable.") from None


def markdown_entry(entry: bytes) -> tuple[str, str, int] | None:
    metadata, raw_path = entry.split(b"\t", 1)
    mode, kind, oid, size = metadata.split()
    if kind != b"blob" or mode not in (b"100644", b"100755"):
        return None
    try:
        path = raw_path.decode()
    except UnicodeDecodeError:
        return None
    name = PurePosixPath(path)
    if name.suffix.lower() != ".md" or any(part.startswith(".") for part in name.parts):
        return None
    return path, oid.decode("ascii"), int(size)


def notes(path: str | None = None) -> dict[str, tuple[str, int]]:
    args = ("--literal-pathspecs", "ls-tree", "--full-tree", "-rlz", "HEAD", "--")
    entries = git(*args) if path is None else git(*args, path)
    files: dict[str, tuple[str, int]] = {}
    for entry in entries.split(b"\0"):
        note = markdown_entry(entry) if entry else None
        if note is not None:
            name, oid, size = note
            files[name] = (oid, size)
    return files


@router.get("/files")
def list_files() -> JSONResponse:
    return JSONResponse(
        {"files": sorted(notes())}, headers={"Cache-Control": "no-store"}
    )


@router.get("/file")
def read_file(path: str | None = None) -> JSONResponse:
    if (
        not path
        or "\0" in path
        or any(part in ("", ".", "..") for part in path.split("/"))
    ):
        raise HTTPException(404, "Wiki file not found.")
    entry = notes(path).get(path)
    if entry is None:
        raise HTTPException(404, "Wiki file not found.")
    oid, size = entry
    if size > MAX_NOTE_BYTES:
        raise HTTPException(413, "This note exceeds the 20 MB viewer limit.")
    try:
        markdown = git("cat-file", "blob", oid).decode()
    except UnicodeDecodeError:
        raise HTTPException(422, "This note is not UTF-8 Markdown.") from None
    return JSONResponse({"markdown": markdown}, headers={"Cache-Control": "no-store"})
