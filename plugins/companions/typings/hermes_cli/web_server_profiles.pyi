from contextlib import AbstractContextManager
from pathlib import Path

def _config_profile_scope(
    profile: str | None,
) -> AbstractContextManager[Path | None]: ...
