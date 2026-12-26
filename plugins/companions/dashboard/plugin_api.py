"""Throwaway spike backend (#38). Not production code."""

import asyncio
import base64
import copy
import json
import os
import queue
import sqlite3
import subprocess
import tempfile
import threading
import time
from contextlib import closing
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request, UploadFile, WebSocket
from fastapi.responses import FileResponse, StreamingResponse
from starlette.formparsers import MultiPartException

router = APIRouter()
UPLOAD_MAX = 100 * 1024 * 1024
VOICE_KEY = {"elevenlabs": "voice_id", "xai": "voice_id", "minimax": "voice_id", "mistral": "voice_id"}


def data_dir() -> Path:
    from hermes_constants import get_default_hermes_root

    path = get_default_hermes_root() / "plugin-data" / "companions"
    path.mkdir(parents=True, exist_ok=True)
    return path


def db() -> sqlite3.Connection:
    conn = sqlite3.connect(data_dir() / "data.db")
    conn.execute("CREATE TABLE IF NOT EXISTS spike_session (id TEXT PRIMARY KEY, profile TEXT, at REAL)")
    return conn


@router.get("/where")
def where() -> dict:
    from hermes_constants import get_hermes_home
    from plugins.plugin_storage import plugin_data_dir

    return {"pid": os.getpid(), "home": str(get_hermes_home()), "plugin_data_dir": str(plugin_data_dir("companions"))}


# --- 1. binary in ---
def model_file() -> Path:
    path = data_dir() / "model.vrm"
    if not path.is_file():
        raise HTTPException(404, f"copy a VRM to {path}")
    return path


@router.get("/model")
def model() -> FileResponse:
    return FileResponse(model_file(), media_type="model/gltf-binary")


@router.get("/model-chunk")
def model_chunk(offset: int, size: int) -> dict:
    path = model_file()
    with path.open("rb") as file:
        file.seek(offset)
        return {"total": path.stat().st_size, "b64": base64.b64encode(file.read(size)).decode()}


# --- 2. speech out ---
def tts_with_voice(voice: str) -> dict:
    """The profile's TTS config with its provider's voice replaced, on a copy."""
    from tools import tts_tool

    config = copy.deepcopy(tts_tool._load_tts_config())
    provider = tts_tool._get_provider(config)
    if voice:
        config.setdefault(provider, {})[VOICE_KEY.get(provider, "voice")] = voice
    return config


def pcm_chunks(text: str, voice: str):
    """Yields (rate, pcm), by the provider's own stream if it has one, else sentence by sentence."""
    from speech.synthesis.streaming import SentenceChunker, resolve_streaming_provider
    from tools import tts_tool

    config = tts_with_voice(voice)
    provider = tts_tool._get_provider(config)
    chunker = SentenceChunker.from_config(config)
    sentences = [*chunker.feed(text), *chunker.flush()]
    streamer = resolve_streaming_provider(config)
    for sentence in sentences:
        if streamer is not None:
            for chunk in streamer.stream(sentence):
                yield streamer.sample_rate, chunk
            continue
        with tempfile.TemporaryDirectory() as folder:
            out = json.loads(
                tts_tool._text_to_speech_single(
                    sentence.strip(),
                    f"{folder}/speech.mp3",
                    provider=provider,
                    tts_config=config,
                    command_provider_config=tts_tool._resolve_command_provider_config(provider, config),
                    want_opus=False,
                    instructions=None,
                )
            )
            if not out.get("success"):
                raise RuntimeError(out.get("error"))
            pcm = subprocess.run(
                ["ffmpeg", "-loglevel", "error", "-i", out["file_path"], "-f", "s16le", "-ac", "1", "-ar", "24000", "-"],
                check=True,
                capture_output=True,
            ).stdout
        yield 24000, pcm


def scoped(companion: str, call, *args):
    """Runs a call under a profile's config and secrets, as Hermes' own audio routes do."""
    from hermes_cli.web_server_profiles import _config_profile_scope

    with _config_profile_scope(companion):
        return call(*args)


def pcm_queue(text: str, voice: str, companion: str) -> queue.Queue:
    """Speaks on one thread, so the profile's scope covers the whole of it. Ends with None."""
    out: queue.Queue = queue.Queue()

    def produce():
        try:
            for item in pcm_chunks(text, voice):
                out.put(item)
        except Exception as error:  # noqa: BLE001
            out.put(error)
        out.put(None)

    threading.Thread(target=scoped, args=(companion, produce), daemon=True).start()
    return out


def take(out: queue.Queue):
    item = out.get(timeout=60)
    if isinstance(item, Exception):
        raise item
    return item


@router.get("/speak")
def speak(text: str, voice: str = "", companion: str = "default") -> StreamingResponse:
    out = pcm_queue(text, voice, companion)
    rate, first = take(out)

    def body():
        yield first
        while (item := take(out)) is not None:
            yield item[1]

    return StreamingResponse(body(), media_type="audio/L16", headers={"X-Sample-Rate": str(rate)})


@router.websocket("/speak-socket")
async def speak_socket(ws: WebSocket) -> None:
    await ws.accept(subprotocol=getattr(ws, "_hermes_ws_subprotocol", None))
    query = ws.query_params
    out = pcm_queue(query["text"], query.get("voice", ""), query.get("companion", "default"))
    while (item := await asyncio.to_thread(take, out)) is not None:
        await ws.send_json({"rate": item[0], "b64": base64.b64encode(item[1]).decode()})
    await ws.send_json({"end": True})
    await asyncio.sleep(30)


# --- 3 and 5. sessions the page made, and what Hermes stored for any session ---
@router.post("/session")
async def record(request: Request) -> dict:
    body = await request.json()
    with closing(db()) as conn, conn:
        conn.execute("INSERT OR REPLACE INTO spike_session VALUES (?, ?, ?)", (body["id"], body["profile"], time.time()))
    return {"ok": True}


@router.get("/stored")
def stored(id: str, of: str) -> dict:
    from hermes_constants import get_default_hermes_root

    root = get_default_hermes_root()
    path = (root if of == "default" else root / "profiles" / of) / "state.db"
    with closing(sqlite3.connect(f"file:{path}?mode=ro", uri=True)) as conn:
        conn.row_factory = sqlite3.Row
        row = conn.execute("SELECT * FROM sessions WHERE id = ?", (id,)).fetchone()
        rows = conn.execute("SELECT role, content FROM messages WHERE session_id = ? ORDER BY id", (id,)).fetchall()
        prompt = (row["system_prompt"] if row else "") or ""
        if row and not prompt:
            kept = conn.execute("SELECT prompt FROM system_prompts WHERE hash = ?", (row["system_prompt_hash"],))
            prompt = (kept.fetchone() or [""])[0]
    at = prompt.find("COMPANION-SPIKE-SECTION")
    return {
        "found": row is not None,
        "source": row["source"] if row else None,
        "section": prompt[at : at + 500] if at >= 0 else None,
        "messages": [{"role": r["role"], "content": (r["content"] or "")[-160:]} for r in rows],
    }


# --- 4. speech in ---
@router.post("/transcribe")
async def transcribe(file: UploadFile, companion: str = "default") -> dict:
    from speech.voice.mode import transcribe_recording

    with tempfile.NamedTemporaryFile(suffix=Path(file.filename or "a.webm").suffix) as out:
        out.write(await file.read())
        out.flush()
        return await asyncio.to_thread(scoped, companion, transcribe_recording, out.name)


# --- 6. upload ---
def bounded(request: Request) -> Request:
    """The request, refusing its body once it passes UPLOAD_MAX, before it is parsed or spooled."""
    if int(request.headers.get("content-length") or 0) > UPLOAD_MAX:
        raise HTTPException(413, "Over 100 MB (declared)")
    received = 0

    async def receive():
        nonlocal received
        message = await request.receive()
        received += len(message.get("body", b""))
        if received > UPLOAD_MAX:
            raise MultiPartException("Over 100 MB (counted)")
        return message

    return Request(request.scope, receive)


@router.post("/upload")
async def upload(request: Request) -> dict:
    form = await bounded(request).form(max_files=1)
    try:
        target = data_dir() / "upload.bin"
        with target.open("wb") as out:
            while chunk := await form["file"].read(1 << 20):
                out.write(chunk)
        return {"stored": target.stat().st_size}
    finally:
        await form.close()


@router.post("/upload-unbounded")
async def upload_unbounded(file: UploadFile) -> dict:
    return {"received": file.size}
