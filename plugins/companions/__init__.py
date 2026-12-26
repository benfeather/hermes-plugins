"""Throwaway spike (#38): a prompt section and a reply rewrite, limited to sessions the page made."""

import sqlite3
from collections.abc import Mapping
from contextlib import closing

MARK = "COMPANION-SPIKE-SECTION"


def is_companion(*session_ids: str) -> bool:
    # The page's backend always runs as the launch profile, while these hooks run in the session's
    # own profile, so both use the one database under the Hermes root, not `plugin_db()`.
    from hermes_constants import get_default_hermes_root

    path = get_default_hermes_root() / "plugin-data" / "companions" / "data.db"
    if not path.is_file():
        return False
    with closing(sqlite3.connect(path)) as db:
        return any(
            db.execute("SELECT 1 FROM spike_session WHERE id = ?", (sid,)).fetchone()
            for sid in session_ids
            if sid
        )


def prompt_section(info: Mapping[str, str]) -> str:
    if not is_companion(info.get("session_id", ""), info.get("conversation_id", "")):
        return ""
    return f"{MARK}: begin each reply with [happy]. Session facts: {dict(info)}"


def rewrite(response_text: str = "", session_id: str = "", **_: object) -> str | None:
    if not is_companion(session_id):
        return None
    return response_text.replace("[happy]", "").strip() + " (SPIKE-REWRITTEN)"


def register(ctx) -> None:
    ctx.register_system_prompt_section("companions.spike", prompt_section)
    ctx.register_hook("transform_llm_output", rewrite)
