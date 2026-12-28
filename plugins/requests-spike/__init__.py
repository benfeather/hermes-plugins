"""Throwaway probe for #74 and #76: tells the page of a prompt that opens, through Hermes' hook, and
answers one from the gateway's process, through a method of its own that reaches into Hermes."""


def register(ctx):
    def opened(session_id, prompt_id, kind, params, **_):
        ctx.emit_to_session(session_id, "opened", {"id": prompt_id, "kind": kind, "params": params})

    def settled(session_id, prompt_id, kind, reason, **_):
        ctx.emit_to_session(session_id, "settled", {"id": prompt_id, "kind": kind, "reason": reason})

    def answer(params, *, session_id, **_):
        # Not a plugin API: Hermes offers none that settles a request
        from gateway.session_server_requests import resolve

        frame = {"jsonrpc": "2.0", "id": params["request_id"], "result": {"value": params["value"]}}
        return {"settled": resolve(frame, session_ok=lambda asked, _events: asked == session_id)}

    ctx.register_hook("on_session_prompt", opened)
    ctx.register_hook("on_session_prompt_settled", settled)
    ctx.register_rpc("answer", answer)
