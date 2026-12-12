"""The page's own read-only API: each route takes an opaque workspace key, never a Honcho URL or key,
and returns only the fields the page shows."""

from fastapi import APIRouter

from .memory_routes import router as memory_router
from .session_routes import router as session_router
from .workspace_routes import router as workspace_router

router = APIRouter()
for part in (workspace_router, session_router, memory_router):
    router.include_router(part)
