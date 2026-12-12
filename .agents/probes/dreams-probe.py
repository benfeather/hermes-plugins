"""Calls the dreams routes against a running dev stack's Honcho: dreams-probe.py <honcho-port>."""

import json
import os
import sys
import tempfile
from pathlib import Path

home = Path(tempfile.mkdtemp())
config = {
    "baseUrl": f"http://localhost:{sys.argv[1]}/v3",
    "workspace": "hermes",
    "peerName": "sam",
}
_ = (home / "honcho.json").write_text(json.dumps({"hosts": {"hermes": config}}))
os.environ["HERMES_HOME"] = str(home)

from honcho_browser import routes
from honcho_browser.dreams import DreamsQuery

key = json.loads(routes.list_workspaces().body)["workspaces"][0]["key"]
for update in ({}, {"type": "card_refresh"}, {"q": "sourdough", "epoch": "1"}):
    page = json.loads(
        routes.list_dreams(
            DreamsQuery(workspace=key, peer="sam").model_copy(update=update)
        ).body
    )
    print(
        update,
        [
            (
                r["id"],
                r["type"],
                r["observer"],
                r["startedAt"],
                r["created"],
                r["removed"],
            )
            for r in page["dreams"]
        ],
    )
first = json.loads(routes.list_dreams(DreamsQuery(workspace=key, peer="sam")).body)[
    "dreams"
][2]["id"]
print(json.dumps(json.loads(routes.show_dream(key, first).body))[:600])
