"""HTTP middleware: request id + request log, and the upload size guard (TRD §7.1, §12)."""

import logging
import re
import time
import uuid
from collections.abc import Awaitable, Callable

from fastapi import Request, Response

from app.config import Settings
from app.errors import ErrorCode, error_response, render_message
from app.log_config import request_id_var

logger = logging.getLogger(__name__)

CallNext = Callable[[Request], Awaitable[Response]]

REQUEST_ID_HEADER = "X-Request-ID"
# Accept a caller's id only if it is short and plain, so it can't inject into log lines.
_VALID_REQUEST_ID = re.compile(r"^[A-Za-z0-9._-]{1,64}$")

UPLOAD_PATH = "/api/v1/documents"
# Room for the multipart boundary and part headers around the file itself.
MULTIPART_OVERHEAD_BYTES = 64 * 1024


def _request_id_from(request: Request) -> str:
    incoming = request.headers.get(REQUEST_ID_HEADER, "")
    return incoming if _VALID_REQUEST_ID.match(incoming) else uuid.uuid4().hex


async def request_context_middleware(request: Request, call_next: CallNext) -> Response:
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


async def upload_size_middleware(request: Request, call_next: CallNext) -> Response:
    """Rejects oversized uploads from the Content-Length header, before the body is read.

    FastAPI parses the whole multipart body (spooling it to disk) before any dependency
    runs, so auth, rate limits and the in-service size check would come too late to stop
    a huge body (TRD §12: size cap read in-stream). Chunked uploads without a length are
    refused, since their size can't be checked up front; browsers and curl always send it.
    """
    if request.method != "POST" or request.url.path != UPLOAD_PATH:
        return await call_next(request)
    settings: Settings = request.app.state.settings
    max_file_bytes = settings.max_upload_mb * 1024 * 1024
    length = request.headers.get("content-length")
    if length is None or not length.isdigit():
        return error_response(ErrorCode.VALIDATION_ERROR, 411)
    if int(length) > max_file_bytes + MULTIPART_OVERHEAD_BYTES:
        message = render_message(ErrorCode.FILE_TOO_LARGE, {"max_mb": settings.max_upload_mb})
        return error_response(ErrorCode.FILE_TOO_LARGE, 413, message)
    return await call_next(request)
