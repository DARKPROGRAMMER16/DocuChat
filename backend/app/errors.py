"""Error codes, user-facing messages (FRD §7) and the handlers that render them (TRD §7.1)."""

import logging
from collections.abc import Mapping
from enum import StrEnum
from typing import Any, cast

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.types import ExceptionHandler

from app.schemas import ErrorBody, ErrorResponse

logger = logging.getLogger(__name__)


class ErrorCode(StrEnum):
    UNAUTHENTICATED = "UNAUTHENTICATED"
    NOT_FOUND = "NOT_FOUND"
    FILE_TOO_LARGE = "FILE_TOO_LARGE"
    NOT_A_PDF = "NOT_A_PDF"
    PDF_ENCRYPTED = "PDF_ENCRYPTED"
    PDF_CORRUPT = "PDF_CORRUPT"
    TOO_MANY_PAGES = "TOO_MANY_PAGES"
    EMPTY_PDF = "EMPTY_PDF"
    DOC_LIMIT_REACHED = "DOC_LIMIT_REACHED"
    NO_TEXT = "NO_TEXT"
    PROCESSING_ERROR = "PROCESSING_ERROR"
    TIMEOUT = "TIMEOUT"
    DOCUMENT_NOT_READY = "DOCUMENT_NOT_READY"
    QUESTION_TOO_LONG = "QUESTION_TOO_LONG"
    VALIDATION_ERROR = "VALIDATION_ERROR"
    DAILY_LIMIT_REACHED = "DAILY_LIMIT_REACHED"
    RATE_LIMITED = "RATE_LIMITED"
    LLM_UNAVAILABLE = "LLM_UNAVAILABLE"
    STORAGE_ERROR = "STORAGE_ERROR"
    INTERNAL_ERROR = "INTERNAL_ERROR"


# Exact texts from FRD §7. Messages with limits ({n}, 20 MB, 10 PDFs, 50 questions) are
# formatted by the caller from settings, so the numbers can't drift from the real limits.
MESSAGES: dict[ErrorCode, str] = {
    ErrorCode.UNAUTHENTICATED: "Your session expired. Please log in again.",
    ErrorCode.NOT_FOUND: "This PDF doesn't exist or was deleted.",
    ErrorCode.FILE_TOO_LARGE: "This file is larger than {max_mb} MB.",
    ErrorCode.NOT_A_PDF: "Only PDF files are supported.",
    ErrorCode.PDF_ENCRYPTED: "This PDF is password-protected. Remove the password and try again.",
    ErrorCode.PDF_CORRUPT: "This PDF looks damaged and can't be opened.",
    ErrorCode.TOO_MANY_PAGES: "This PDF has {n} pages. The limit is {max_pages}.",
    ErrorCode.EMPTY_PDF: "This PDF has no pages.",
    ErrorCode.DOC_LIMIT_REACHED: "You've reached {max_docs} PDFs. Delete one to upload more.",
    ErrorCode.NO_TEXT: "This PDF has no selectable text. Scanned PDFs aren't supported yet.",
    ErrorCode.PROCESSING_ERROR: (
        "Something went wrong while reading this PDF. Please delete it and try again."
    ),
    ErrorCode.TIMEOUT: "Processing timed out. Please delete and upload again.",
    ErrorCode.DOCUMENT_NOT_READY: "This PDF is still processing.",
    ErrorCode.QUESTION_TOO_LONG: "Questions can be up to {max_chars:,} characters.",
    ErrorCode.VALIDATION_ERROR: "Please check your input.",
    ErrorCode.DAILY_LIMIT_REACHED: (
        "You've reached today's limit of {limit} questions. It resets at midnight UTC."
    ),
    ErrorCode.RATE_LIMITED: "You're going a bit fast. Try again in a few seconds.",
    ErrorCode.LLM_UNAVAILABLE: "The AI service is busy. Please try again.",
    ErrorCode.STORAGE_ERROR: "We couldn't reach file storage. Please try again.",
    ErrorCode.INTERNAL_ERROR: "Something went wrong. Please try again.",
}


def render_message(code: ErrorCode, params: Mapping[str, object] | None = None) -> str:
    """FRD §7 text for `code`, with its placeholders filled from `params`.

    Raises KeyError if a templated message is missing a param, so "{max_mb}" can never
    reach a user.
    """
    return MESSAGES[code].format(**(params or {}))


class AppError(Exception):
    """Raise from services; rendered as {"error": {...}} with the given status.

    Pass `params` for messages with placeholders, e.g.
    `AppError(ErrorCode.FILE_TOO_LARGE, 413, params={"max_mb": settings.max_upload_mb})`.
    """

    def __init__(
        self,
        code: ErrorCode,
        status: int,
        params: Mapping[str, object] | None = None,
        details: dict[str, Any] | None = None,
        headers: Mapping[str, str] | None = None,
    ) -> None:
        self.code = code
        self.status = status
        self.message = render_message(code, params)
        self.details = details or {}
        self.headers = headers
        super().__init__(f"{code}: {self.message}")


def error_response(
    code: ErrorCode,
    status: int,
    message: str | None = None,
    details: dict[str, Any] | None = None,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    text = message if message is not None else render_message(code)
    body = ErrorResponse(error=ErrorBody(code=code, message=text, details=details or {}))
    return JSONResponse(body.model_dump(), status_code=status, headers=headers)


# Framework HTTP errors still use our error shape (TRD §7.1). FRD §7 has no code for a
# wrong method, so 405 is reported as NOT_FOUND (no such route for that method).
_HTTP_STATUS_CODES: dict[int, ErrorCode] = {
    401: ErrorCode.UNAUTHENTICATED,
    404: ErrorCode.NOT_FOUND,
    405: ErrorCode.NOT_FOUND,
    413: ErrorCode.FILE_TOO_LARGE,
    429: ErrorCode.RATE_LIMITED,
}


async def _app_error_handler(_: Request, exc: AppError) -> JSONResponse:
    return error_response(exc.code, exc.status, exc.message, exc.details, exc.headers)


async def _validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    # Only field locations and error types: input values may contain user text.
    fields = [
        {"loc": [str(part) for part in err["loc"]], "type": err["type"]} for err in exc.errors()
    ]
    return error_response(ErrorCode.VALIDATION_ERROR, 422, details={"fields": fields})


async def _http_error_handler(_: Request, exc: StarletteHTTPException) -> JSONResponse:
    default = ErrorCode.INTERNAL_ERROR if exc.status_code >= 500 else ErrorCode.VALIDATION_ERROR
    code = _HTTP_STATUS_CODES.get(exc.status_code, default)
    # 413 from the framework has no known limit to fill in, so use the generic text.
    message = render_message(ErrorCode.VALIDATION_ERROR) if code in _TEMPLATED else None
    return error_response(code, exc.status_code, message, headers=exc.headers)


_TEMPLATED = {code for code, text in MESSAGES.items() if "{" in text}


def register_error_handlers(app: FastAPI) -> None:
    # Starlette types handlers as taking any Exception; it calls each one only with the
    # class it was registered for, so the narrower signatures are safe.
    app.add_exception_handler(AppError, cast(ExceptionHandler, _app_error_handler))
    app.add_exception_handler(
        RequestValidationError, cast(ExceptionHandler, _validation_error_handler)
    )
    app.add_exception_handler(StarletteHTTPException, cast(ExceptionHandler, _http_error_handler))
