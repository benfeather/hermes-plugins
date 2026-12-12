"""The fake Honcho's paths and answers for the `shared` workspace the route tests read."""

import re

from fake_honcho import FakeHoncho
from route_helpers import paged

PAID_SEARCH = re.compile(r"/v3/workspaces/[^/]+/peers/[^/]+/search")
ALLOWLIST = [
    ("POST", re.compile(r"/v3/workspaces/[^/]+/peers/list")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/peers/[^/]+/sessions")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/scopes/[^/]+/sessions/list")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/sessions/list")),
    ("GET", re.compile(r"/v3/workspaces/[^/]+/sessions/[^/]+/summaries")),
    ("GET", re.compile(r"/v3/workspaces/[^/]+/sessions/[^/]+/peers")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/sessions/[^/]+/messages/list")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/conclusions/list")),
    ("GET", re.compile(r"/v3/workspaces/[^/]+/conclusions/[^/]+")),
    ("GET", re.compile(r"/v3/workspaces/[^/]+/sessions/[^/]+/messages/[^/]+")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/dreams/list")),
    ("GET", re.compile(r"/v3/workspaces/[^/]+/dreams/[^/]+")),
    ("POST", PAID_SEARCH),
    ("GET", re.compile(r"/v3/workspaces/[^/]+/peers/[^/]+/card")),
    ("POST", re.compile(r"/v3/workspaces/[^/]+/peers/[^/]+/representation")),
]
PEERS = "/v3/workspaces/shared/peers/list"
SAM_SESSIONS = "/v3/workspaces/shared/peers/sam/sessions"
LAPTOP_SESSIONS = "/v3/workspaces/shared/scopes/sam-laptop/sessions/list"
SESSION_LIST = "/v3/workspaces/shared/sessions/list"
LISBON = "/v3/workspaces/shared/sessions/lisbon"
DETAIL_CALLS = [
    ("POST", SESSION_LIST),
    ("GET", f"{LISBON}/summaries"),
    ("GET", f"{LISBON}/peers"),
    ("POST", f"{LISBON}/messages/list"),
]


def answer_lisbon(honcho: FakeHoncho) -> None:
    """Answer the calls for the `lisbon` session's detail."""
    honcho.answers[("POST", SESSION_LIST)] = (
        200,
        {
            "items": [
                {
                    "id": "lisbon",
                    "created_at": "2026-10-03T19:12:00Z",
                    "metadata": {"secret": "unshown"},
                }
            ],
            "next_page": None,
        },
    )
    honcho.answers[("GET", f"{LISBON}/summaries")] = (
        200,
        {
            "id": "lisbon",
            "short_summary": {
                "content": "Sam plans\na trip.",
                "message_id": "m2",
                "summary_type": "short",
                "created_at": "2026-10-03T20:00:00Z",
                "token_count": 5,
            },
            "long_summary": None,
        },
    )
    honcho.answers[("GET", f"{LISBON}/peers")] = paged(
        {
            "": {"items": [{"id": "sam"}], "next_page": "more"},
            "more": {"items": [{"id": "hermes"}], "next_page": None},
        }
    )
    honcho.answers[("POST", f"{LISBON}/messages/list")] = (
        200,
        {
            "items": [
                {
                    "id": "m1",
                    "peer_id": "sam",
                    "content": "Where should\nI stay?",
                    "created_at": "2026-10-03T19:12:00Z",
                    "token_count": 4,
                    "metadata": {},
                },
                {
                    "id": "m2",
                    "peer_id": "hermes",
                    "content": "Alfama.",
                    "created_at": "2026-10-03T19:14:00Z",
                    "token_count": 2,
                    "metadata": {},
                },
            ],
            "next_page": "messages-2",
        },
    )


def answer_shared_workspace(honcho: FakeHoncho) -> None:
    """Answer the `shared` workspace's peers, `sam`'s sessions, and the `lisbon` session."""
    honcho.answers[("POST", PEERS)] = paged(
        {
            "": {
                "items": [{"id": "sam"}, {"id": "hermes"}],
                "next_page": "cursor-2",
            },
            "cursor-2": {"items": [], "next_page": None},
        }
    )
    honcho.answers[("POST", SAM_SESSIONS)] = (
        200,
        {
            "items": [
                {
                    "id": "20261003_191204_8c2f1a",
                    "created_at": "2026-10-03T19:12:00Z",
                    "metadata": {"secret": "unshown"},
                    "is_active": True,
                    "workspace_id": "shared",
                    "configuration": {},
                }
            ],
            "next_page": "sessions-2",
        },
    )
    answer_lisbon(honcho)
