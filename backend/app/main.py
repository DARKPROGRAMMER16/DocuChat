"""DocuChat API entry point: app factory, middleware, routers (TRD §4, §7.1).

Run: uv run uvicorn app.main:app --reload --port 8000
"""

import logging
import re
import time
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.auth import TokenVerifier
from app.config import Settings, get_settings
from app.db import create_engine, create_sessionmaker
from app.errors import ErrorCode, error_response, register_error_handlers
from app.log_config import configure_logging, request_id_var
from app.routers import health, usage

logger = logging.getLogger(__name__)

REQUEST_ID_HEADER = "X-Request-ID"
# Accept a caller's id only if it is short and plain, so it can't inject into log lines.
_VALID_REQUEST_ID = re.compile(r"^[A-Za-z0-9._-]{1,64}$")


def _request_id_from(request: Request) -> str:
    incoming = request.headers.get(REQUEST_ID_HEADER, "")
    return incoming if _VALID_REQUEST_ID.match(incoming) else uuid.uuid4().hex


async def request_context_middleware(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    """Sets X-Request-ID on every response and logs one line per request.

    Unhandled exceptions are turned into INTERNAL_ERROR here rather than in an exception
    handler, because Starlette renders those outside the middleware stack and the
    response would lose its X-Request-ID.
    """
    request_id = _request_id_from(request)
    token = request_id_var.set(request_id)
    started = time.perf_counter()
    try:
        try:
            response = await call_next(request)
        except Exception:
            logger.exception("unhandled error")
            response = error_response(ErrorCode.INTERNAL_ERROR, 500)
        response.headers[REQUEST_ID_HEADER] = request_id
        logger.info(
            "request",
            extra={
                "method": request.method,
                "route": request.url.path,
                "status": response.status_code,
                "duration_ms": round((time.perf_counter() - started) * 1000, 1),
            },
        )
        return response
    finally:
        request_id_var.reset(token)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging(settings.log_level)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        engine = create_engine(settings)
        app.state.sessionmaker = create_sessionmaker(engine)
        yield
        await engine.dispose()

    app = FastAPI(title="DocuChat API", version=__version__, lifespan=lifespan)
    app.state.settings = settings
    app.state.token_verifier = TokenVerifier.from_settings(settings)
    register_error_handlers(app)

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
    return app


app = create_app()
