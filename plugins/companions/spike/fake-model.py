"""A slow OpenAI-compatible model: streams words, calls a tool when asked, echoes the prompt section."""

import json
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def do_GET(self):
        self.reply({"object": "list", "data": [{"id": "mock-model", "object": "model"}]})

    def reply(self, body):
        data = json.dumps(body).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if "messages" not in body:
            self.send_error(404)
            return
        messages = body["messages"]
        section = "COMPANION-SPIKE-SECTION" in json.dumps(messages[0])
        last = messages[-1]
        text = json.dumps(last.get("content"))
        tools = [t["function"]["name"] for t in body.get("tools") or []]
        print(len(messages), last["role"], text[:80], "section", section, "tools", tools[:40], flush=True)
        words = f"{'[happy] ' if section else ''}Section seen: {section}. " + "This is a slow streamed reply. " * (
            40 if "long" in text else 2
        )
        call = last["role"] == "user" and "use a tool" in text and "terminal" in tools
        if not body.get("stream"):
            message = {"role": "assistant", "content": words}
            self.reply({"id": "x", "object": "chat.completion", "created": 0, "model": "mock-model", "choices": [{"index": 0, "message": message, "finish_reason": "stop"}], "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2}})
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()

        def send(delta, finish=None):
            chunk = {"id": "x", "object": "chat.completion.chunk", "created": 0, "model": "mock-model", "choices": [{"index": 0, "delta": delta, "finish_reason": finish}]}
            self.wfile.write(f"data: {json.dumps(chunk)}\n\n".encode())
            self.wfile.flush()

        try:
            send({"role": "assistant", "content": ""})
            if call:
                send({"content": "[happy] Let me look. "})
                send({"tool_calls": [{"index": 0, "id": f"call_{time.time_ns()}", "type": "function", "function": {"name": "terminal", "arguments": json.dumps({"command": "echo spike-tool"})}}]})
                send({}, "tool_calls")
            else:
                for word in words.split(" "):
                    send({"content": word + " "})
                    time.sleep(0.08)
                send({}, "stop")
            self.wfile.write(b"data: [DONE]\n\n")
        except (BrokenPipeError, ConnectionResetError):
            print("client closed the stream", flush=True)


ThreadingHTTPServer(("0.0.0.0", 8000), Handler).serve_forever()
