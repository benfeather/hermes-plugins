import os
import shlex
import subprocess
from pathlib import Path, PurePosixPath

from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse

router = APIRouter()
MAX_NOTE_BYTES = 20_000_000


def wiki_path() -> Path:
    """The wiki's checkout: `WIKI_PATH`, or `~/wiki` as Hermes' `llm-wiki` skill falls back to."""
    return Path(os.environ.get("WIKI_PATH") or Path.home() / "wiki")


class GitError(Exception):
    """Git could not run, or failed, against the wiki's repository."""


def run_git(*args: str) -> subprocess.CompletedProcess[bytes]:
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
            check=False,
            timeout=10,
        )
    except (OSError, subprocess.SubprocessError):
        raise GitError from None


def git(*args: str) -> bytes:
    result = run_git(*args)
    if result.returncode != 0:
        raise GitError
    return result.stdout


def step(text: str, command: str | None = None) -> dict[str, str]:
    return {"text": text} if command is None else {"text": text, "command": command}


def setup_steps(state: str, path: str) -> tuple[str, list[dict[str, str]]]:
    quoted = shlex.quote(path)
    restart = "set WIKI_PATH in $HERMES_HOME/.env to a Git checkout of Markdown notes, then restart Hermes"
    if state == "missing":
        return "No wiki found", [
            step(
                f"There is no folder at {path}, where Hermes looks for the wiki: WIKI_PATH, "
                + "or ~/wiki when that is unset. Hermes' llm-wiki skill keeps its wiki there."
            ),
            step("Clone your wiki there:", f"git clone <your wiki's URL> {quoted}"),
            step(f"Or {restart}."),
        ]
    if state == "not-git":
        return "The wiki is not a Git repository", [
            step(
                f"{path} is a folder, but not a Git checkout. "
                + "This page shows only committed notes."
            ),
            step(
                "Make it one and commit the notes:",
                f"git -C {quoted} init && git -C {quoted} add . "
                + f"&& git -C {quoted} commit -m 'Add notes'",
            ),
            step(f"Or {restart}."),
        ]
    if state == "no-commits":
        return "No notes are committed yet", [
            step(
                f"{path} is a Git repository with no commits. "
                + "This page shows only committed notes."
            ),
            step(
                "Commit the notes:",
                f"git -C {quoted} add . && git -C {quoted} commit -m 'Add notes'",
            ),
        ]
    return "The wiki can't be read", [
        step(f"Git could not read the repository at {path}."),
        step("Check that Git is installed and the repository is intact, then refresh."),
    ]


def setup_state() -> str | None:
    """Why the wiki can't be listed yet, or None when its repository has commits to read."""
    path = wiki_path()
    if not path.is_dir():
        return "missing"
    if not (path / ".git").exists():
        return "not-git"
    try:
        head = run_git("rev-parse", "--verify", "--quiet", "HEAD^{commit}")
    except GitError:
        return "git-error"
    # `--verify --quiet` exits 1 for a missing commit, and 128 when Git can't read the repository
    return (
        None
        if head.returncode == 0
        else "no-commits"
        if head.returncode == 1
        else "git-error"
    )


def setup(state: str) -> dict[str, object]:
    path = str(wiki_path())
    title, steps = setup_steps(state, path)
    return {"state": state, "title": title, "path": path, "steps": steps}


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


def listing() -> dict[str, object]:
    state = setup_state()
    if state is None:
        try:
            return {"files": sorted(notes())}
        except GitError:
            state = "git-error"
    return {"setup": setup(state)}


@router.get("/files")
def list_files() -> JSONResponse:
    """The committed notes' paths, or how to set the wiki up when there are none to read."""
    return JSONResponse(listing(), headers={"Cache-Control": "no-store"})


@router.get("/file")
def read_file(path: str | None = None) -> JSONResponse:
    try:
        return read_note(path)
    except GitError:
        raise HTTPException(503, "The wiki checkout is unavailable.") from None


def read_note(path: str | None) -> JSONResponse:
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
