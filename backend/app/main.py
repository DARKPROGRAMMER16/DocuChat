"""DocuChat API entry point: app factory, middleware, routers (TRD §4, §7.1).

Run: uv run uvicorn app.main:app --reload --port 8000
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.auth import TokenVerifier
from app.config import Settings, get_settings
from app.db import create_engine, create_sessionmaker
from app.deps import RateLimiter
from app.errors import register_error_handlers
from app.log_config import configure_logging
from app.middleware import (
    REQUEST_ID_HEADER,
    request_context_middleware,
    upload_size_middleware,
)
from app.routers import documents, health, usage
from app.services.storage import SupabasePdfStorage


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging(settings.log_level)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        engine = create_engine(settings)
        app.state.sessionmaker = create_sessionmaker(engine)
        storage = SupabasePdfStorage.from_settings(settings)
        app.state.storage = storage
        yield
        await storage.close()
        await engine.dispose()

    app = FastAPI(title="DocuChat API", version=__version__, lifespan=lifespan)
    app.state.settings = settings
    app.state.token_verifier = TokenVerifier.from_settings(settings)
    app.state.rate_limiter = RateLimiter()
    register_error_handlers(app)

    # Middleware added later wraps the earlier ones: CORS → request context → upload guard.
    app.middleware("http")(upload_size_middleware)
    app.middleware("http")(request_context_middleware)
    # Added last so it is outermost: error responses get CORS headers too.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", REQUEST_ID_HEADER],
        expose_headers=[REQUEST_ID_HEADER, "Retry-After"],
    )

    app.include_router(health.router)
    app.include_router(usage.router)
    app.include_router(documents.router)
    return app


app = create_app()
