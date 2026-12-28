"""The companions' part in Hermes' own process: what they add to their sessions' system prompts, and
how their replies are stored without markers and sent to the model with them. The page's backend and
the page load from dashboard/ and desktop/."""

from collections.abc import Callable, Mapping, Sequence
from typing import Protocol


class PluginContext(Protocol):
    """The part of what Hermes hands a plugin that this one uses."""

    def register_system_prompt_section(
        self, id: str, content: Callable[[Mapping[str, str]], str]
    ) -> object:
        """Have Hermes add what the function returns for a session to that session's prompt."""
        ...

    def register_hook(
        self, hook_name: str, callback: Callable[..., str | None]
    ) -> object:
        """Have Hermes call the function at that point of a turn, with its arguments by name."""
        ...

    def register_middleware(
        self,
        kind: str,
        callback: Callable[
            [Mapping[str, object], Callable[[Mapping[str, object]], object], str],
            object,
        ],
    ) -> object:
        """Have Hermes make that kind of call through the function, with its arguments by name."""
        ...


def _companion_section(session: Mapping[str, str]) -> str:
    # The backend's package loads FastAPI, which every `hermes` command would otherwise wait for
    from .dashboard.companions_backend.prompt_section import companion_section

    return companion_section(session)


def _strip_final_reply(response_text: str, session_id: str) -> str | None:
    from .dashboard.companions_backend.reply_hooks import strip_final_reply

    return strip_final_reply(response_text, session_id)


def _forget_deleted(
    session_id: str, reason: str, deleted_ids: Sequence[str] = ()
) -> None:
    from .dashboard.companions_backend.reply_hooks import forget_deleted

    forget_deleted(session_id, reason, deleted_ids)


def _call_model(
    request: Mapping[str, object],
    next_call: Callable[[Mapping[str, object]], object],
    session_id: str,
) -> object:
    from .dashboard.companions_backend.reply_hooks import call_model

    return call_model(request, next_call, session_id)


def register(ctx: PluginContext) -> None:
    """Add the companions' section to the system prompts of the sessions their page creates, take the
    markers it asks for out of their stored replies, send them back to the model, and forget what was
    kept of a session that is deleted."""
    _ = ctx.register_system_prompt_section("companions", _companion_section)
    _ = ctx.register_hook("transform_llm_output", _strip_final_reply)
    _ = ctx.register_hook("on_session_delete", _forget_deleted)
    _ = ctx.register_middleware("llm_execution", _call_model)
