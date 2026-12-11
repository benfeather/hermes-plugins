from contextlib import AbstractContextManager
from pathlib import Path

from persistence.conversation.sessions import Sessions

class Persistence:
    @property
    def sessions(self) -> Sessions: ...

def open_persistence_reader(
    target: str | Path,
) -> AbstractContextManager[Persistence]: ...
