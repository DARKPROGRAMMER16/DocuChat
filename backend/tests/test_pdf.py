"""Upload validation (TRD §13.2 item 1): one test per FRD §7 upload error."""

import pytest

from app.errors import AppError, ErrorCode
from app.services.pdf import check_size, count_pages, title_from_filename
from tests.pdfs import (
    CORRUPT_PDF,
    EMPTY_PDF,
    TEXT_FILE,
    blank_pages_pdf,
    encrypted_pdf,
    text_pdf,
)

MAX_PAGES = 200


def error_of(fn: object, *args: object) -> AppError:
    with pytest.raises(AppError) as excinfo:
        fn(*args)  # type: ignore[operator]
    return excinfo.value


def test_valid_pdf_returns_page_count() -> None:
    assert count_pages(text_pdf(), MAX_PAGES) == 3


def test_text_file_is_not_a_pdf() -> None:
    error = error_of(count_pages, TEXT_FILE, MAX_PAGES)

    assert (error.code, error.status) == (ErrorCode.NOT_A_PDF, 415)


def test_damaged_pdf_is_corrupt() -> None:
    error = error_of(count_pages, CORRUPT_PDF, MAX_PAGES)

    assert (error.code, error.status) == (ErrorCode.PDF_CORRUPT, 422)


def test_password_protected_pdf_is_encrypted() -> None:
    error = error_of(count_pages, encrypted_pdf(), MAX_PAGES)

    assert (error.code, error.status) == (ErrorCode.PDF_ENCRYPTED, 422)


def test_pdf_without_pages_is_empty() -> None:
    error = error_of(count_pages, EMPTY_PDF, MAX_PAGES)

    assert (error.code, error.status) == (ErrorCode.EMPTY_PDF, 422)


def test_201_page_pdf_is_too_many_pages() -> None:
    error = error_of(count_pages, blank_pages_pdf(201), MAX_PAGES)

    assert (error.code, error.status) == (ErrorCode.TOO_MANY_PAGES, 422)
    assert error.message == "This PDF has 201 pages. The limit is 200."
    assert error.details == {"pages": 201}


def test_200_page_pdf_is_allowed() -> None:
    assert count_pages(blank_pages_pdf(200), MAX_PAGES) == 200


def test_file_over_size_limit_is_too_large() -> None:
    error = error_of(check_size, b"x" * (1024 * 1024 + 1), 1)

    assert (error.code, error.status) == (ErrorCode.FILE_TOO_LARGE, 413)
    assert error.message == "This file is larger than 1 MB."


def test_file_exactly_at_size_limit_is_allowed() -> None:
    check_size(b"x" * (1024 * 1024), 1)


@pytest.mark.parametrize(
    ("filename", "title"),
    [
        ("Contract.pdf", "Contract"),
        ("notes.PDF", "notes"),
        ("  spaced name .pdf ", "spaced name"),
        ("no-extension", "no-extension"),
        (".pdf", "Untitled PDF"),
        (None, "Untitled PDF"),
        ("a" * 200 + ".pdf", "a" * 120),
    ],
)
def test_title_comes_from_filename(filename: str | None, title: str) -> None:
    assert title_from_filename(filename) == title
