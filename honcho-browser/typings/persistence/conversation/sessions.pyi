from dataclasses import dataclass

@dataclass(frozen=True)
class SessionQuery:
    include_children: bool = False
    include_archived: bool = False
    include_hidden: bool = False
    include_subagents: bool = False

@dataclass(frozen=True)
class SessionWindow:
    limit: int | None
    offset: int = 0

class SessionRecord:
    session_id: str
    title: str | None

class SessionListEntry:
    session: SessionRecord
    lineage_root_id: str | None

class Sessions:
    def list_sessions(
        self,
        query: SessionQuery,
        window: SessionWindow = ...,
        *,
        compact_rows: bool = False,
        include_preview: bool = True,
    ) -> tuple[SessionListEntry, ...]: ...
