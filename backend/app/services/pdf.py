"""Upload validation for PDFs (TRD §7.4 steps 3-5, FRD FR-11, FR-12). Pure: no I/O."""

import logging

import pymupdf

from app.errors import AppError, ErrorCode

logger = logging.getLogger(__name__)

PDF_MAGIC = b"%PDF-"
MAX_TITLE_CHARS = 120
FALLBACK_TITLE = "Untitled PDF"
PDF_SUFFIX = ".pdf"


def check_size(data: bytes, max_upload_mb: int) -> None:
    if len(data) > max_upload_mb * 1024 * 1024:
        raise AppError(ErrorCode.FILE_TOO_LARGE, 413, params={"max_mb": max_upload_mb})


def count_pages(data: bytes, max_pages: int) -> int:
    """Returns the page count, or raises the FRD §7 error for the first failed check.

    CPU-bound for big files: call it through asyncio.to_thread.
    """
    if not data.startswith(PDF_MAGIC):
        raise AppError(ErrorCode.NOT_A_PDF, 415)
    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except (pymupdf.FileDataError, RuntimeError, ValueError) as exc:
        logger.info("pdf: cannot open (%s)", type(exc).__name__)
        raise AppError(ErrorCode.PDF_CORRUPT, 422) from exc
    with doc:
        if doc.needs_pass or doc.is_encrypted:
            raise AppError(ErrorCode.PDF_ENCRYPTED, 422)
        pages = doc.page_count
    if pages == 0:
        raise AppError(ErrorCode.EMPTY_PDF, 422)
    if pages > max_pages:
        raise AppError(
            ErrorCode.TOO_MANY_PAGES,
            422,
            params={"n": pages, "max_pages": max_pages},
            details={"pages": pages},
        )
    return pages


def title_from_filename(filename: str | None) -> str:
    """File name without `.pdf`, trimmed to 120 characters (FR-12)."""
    name = (filename or "").strip()
    if name.lower().endswith(PDF_SUFFIX):
        name = name[: -len(PDF_SUFFIX)]
    return name.strip()[:MAX_TITLE_CHARS].strip() or FALLBACK_TITLE
