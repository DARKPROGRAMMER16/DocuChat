import logging

import pytest

from app.config import Settings
from app.errors import AppError, ErrorCode, render_message
from app.main import create_app


def test_templated_message_is_filled_from_params() -> None:
    error = AppError(ErrorCode.TOO_MANY_PAGES, 422, params={"n": 201, "max_pages": 200})

    assert error.message == "This PDF has 201 pages. The limit is 200."


def test_templated_message_without_params_fails_loudly() -> None:
    with pytest.raises(KeyError):
        AppError(ErrorCode.FILE_TOO_LARGE, 413)


def test_question_limit_message_uses_thousands_separator() -> None:
    message = render_message(ErrorCode.QUESTION_TOO_LONG, {"max_chars": 1000})

    assert message == "Questions can be up to 1,000 characters."


def test_creating_the_app_keeps_existing_log_handlers(
    settings: Settings, caplog: pytest.LogCaptureFixture
) -> None:
    create_app(settings)
    create_app(settings)

    logging.getLogger("probe").warning("still captured")

    assert "still captured" in caplog.text
