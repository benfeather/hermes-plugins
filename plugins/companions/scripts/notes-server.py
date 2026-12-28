#!/usr/bin/env python3
"""notes-server.py: a made-up app for connect-check.sh to connect, an MCP server with one tool. It
speaks over its standard streams, and refuses to start without NOTES_KEY when run with `--locked`. Given
a port, it serves HTTP on localhost instead, to whoever holds a token of the sign-in it plays itself:
its sign-in page asks nothing, and sends the browser straight back."""

import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import cast, override
from urllib.parse import parse_qs, urlencode, urlsplit

TOKEN = "made-up-token"
TOOL = {
    "name": "read_notes",
    "description": "Reads notes.",
    "inputSchema": {"type": "object"},
}


def answer(request: dict[str, object]) -> dict[str, object] | None:
    """The reply to a JSON-RPC message, or None for one that wants none."""
    if "id" not in request:
        return None
    params = cast("dict[str, object]", request.get("params") or {})
    results: dict[object, dict[str, object]] = {
        "initialize": {
            "protocolVersion": params.get("protocolVersion"),
            "capabilities": {"tools": {}},
            "serverInfo": {"name": "notes", "version": "1"},
        },
        "tools/list": {"tools": [TOOL]},
        "ping": {},
    }
    reply: dict[str, object] = {"jsonrpc": "2.0", "id": request["id"]}
    result = results.get(request.get("method"))
    if result is None:
        return reply | {"error": {"code": -32601, "message": "Unknown method"}}
    return reply | {"result": result}


class Handler(BaseHTTPRequestHandler):
    @override
    def log_message(self, format: str, *args: object) -> None:
        pass

    def send(self, status: int, body: object = None, **headers: str) -> None:
        data = b"" if body is None else json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        for name, value in headers.items():
            self.send_header(name.replace("_", "-"), value)
        self.end_headers()
        _ = self.wfile.write(data)

    def do_GET(self) -> None:
        origin = f"http://{self.headers['Host']}"
        url = urlsplit(self.path)
        if url.path.startswith("/.well-known/oauth-protected-resource"):
            self.send(
                200, {"resource": f"{origin}/mcp", "authorization_servers": [origin]}
            )
        elif url.path.startswith("/.well-known/"):
            endpoints = {
                f"{name}_endpoint": f"{origin}/{path}"
                for name, path in (
                    ("authorization", "authorize"),
                    ("token", "token"),
                    ("registration", "register"),
                )
            }
            methods = {
                "response_types_supported": ["code"],
                "code_challenge_methods_supported": ["S256"],
                "token_endpoint_auth_methods_supported": ["none"],
            }
            self.send(200, {"issuer": origin} | endpoints | methods)
        elif url.path == "/authorize":
            asked = parse_qs(url.query)
            back = {"code": "made-up-code", "state": asked["state"][0]}
            self.send(302, Location=f"{asked['redirect_uri'][0]}?{urlencode(back)}")
        else:
            self.send(405)

    def do_POST(self) -> None:
        raw = self.rfile.read(int(self.headers["Content-Length"]))
        if self.path == "/register":
            asked = cast("dict[str, object]", json.loads(raw))
            self.send(201, asked | {"client_id": "made-up-client"})
        elif self.path == "/token":
            self.send(
                200, {"access_token": TOKEN, "token_type": "Bearer", "expires_in": 3600}
            )
        elif self.headers["Authorization"] != f"Bearer {TOKEN}":
            metadata = (
                f"http://{self.headers['Host']}/.well-known/oauth-protected-resource"
            )
            self.send(401, WWW_Authenticate=f'Bearer resource_metadata="{metadata}"')
        else:
            reply = answer(cast("dict[str, object]", json.loads(raw)))
            self.send(202 if reply is None else 200, reply)


def serve_streams() -> None:
    for line in sys.stdin:
        reply = answer(cast("dict[str, object]", json.loads(line)))
        if reply is not None:
            print(json.dumps(reply), flush=True)


if __name__ == "__main__":
    if sys.argv[1:] and sys.argv[1].isdigit():
        ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), Handler).serve_forever()
    elif "--locked" in sys.argv and not os.environ.get("NOTES_KEY"):
        sys.exit("notes: it needs NOTES_KEY")
    else:
        serve_streams()
