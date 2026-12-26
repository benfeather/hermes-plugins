"""The companions' part in Hermes' own process: what they add to their sessions' system prompts. The
page's backend and the page load from dashboard/ and desktop/."""

from collections.abc import Callable, Mapping
from typing import Protocol


class PluginContext(Protocol):
    """The part of what Hermes hands a plugin that this one uses."""

    def register_system_prompt_section(
        self, id: str, content: Callable[[Mapping[str, str]], str]
    ) -> object:
        """Have Hermes add what the function returns for a session to that session's prompt."""
        ...


def _companion_section(session: Mapping[str, str]) -> str:
    # The backend's package loads FastAPI, which every `hermes` command would otherwise wait for
    from .dashboard.companions_backend.prompt_section import companion_section

    return companion_section(session)


def register(ctx: PluginContext) -> None:
    """Add the companions' section to the system prompts of the sessions their page creates."""
    _ = ctx.register_system_prompt_section("companions", _companion_section)
