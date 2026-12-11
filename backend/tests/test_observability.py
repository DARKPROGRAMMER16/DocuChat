"""Sentry setup (TRD §13.1) and what it may send (TRD §12)."""

import json
from collections.abc import Iterator
from typing import Any

import pytest
import sentry_sdk
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel
from sentry_sdk.integrations.langchain import LangchainIntegration
from sentry_sdk.integrations.openai import OpenAIIntegration

from app.config import Settings
from app.observability import init_sentry, sentry_options

FAKE_DSN = "https://public@sentry.example.invalid/1"
PRIVATE_TEXT = "the confidential clause on page nine"


class _Question(BaseModel):
    question: str


@pytest.fixture
def sent_events() -> Iterator[list[dict[str, Any]]]:
    """Starts Sentry like production, but keeps events in a list instead of sending them."""
    events: list[dict[str, Any]] = []

    options = sentry_options(Settings(sentry_dsn=FAKE_DSN, env="test"), release="test")  # type: ignore[call-arg]
    scrub = options["before_send"]

    def scrub_and_keep(event: dict[str, Any], hint: dict[str, Any]) -> None:
        events.append(scrub(event, hint))

    sentry_sdk.init(**options | {"traces_sample_rate": 0.0, "before_send": scrub_and_keep})
    yield events
    sentry_sdk.init()  # no DSN: switch Sentry off for the other tests


def test_sentry_stays_off_without_a_dsn(settings: Settings) -> None:
    assert init_sentry(settings.model_copy(update={"sentry_dsn": ""}), release="test") is False


def test_sentry_reports_the_environment_and_release(settings: Settings) -> None:
    options = sentry_options(settings.model_copy(update={"sentry_dsn": FAKE_DSN}), "1.2.3")

    assert options["environment"] == "test"
    assert options["release"] == "1.2.3"


def test_error_report_leaves_out_the_question(
    app: FastAPI, sent_events: list[dict[str, Any]]
) -> None:
    @app.post("/boom")
    async def boom(body: _Question) -> None:
        question_in_a_local = body.question  # noqa: F841  # must not be sent as a frame variable
        raise RuntimeError("ingestion failed")

    with TestClient(app) as client:
        client.post("/boom", json={"question": PRIVATE_TEXT})

    assert sent_events, "the error should still be reported"
    assert PRIVATE_TEXT not in json.dumps(sent_events, default=str)


def test_error_report_leaves_out_text_in_the_exception_message(
    app: FastAPI, sent_events: list[dict[str, Any]]
) -> None:
    # Provider errors can echo the prompt, e.g. a moderation error quoting the flagged input.
    @app.get("/boom")
    async def boom() -> None:
        raise RuntimeError(f"Error code: 403 - flagged input: {PRIVATE_TEXT}")

    with TestClient(app) as client:
        client.get("/boom")

    assert sent_events, "the error should still be reported"
    assert "RuntimeError" in json.dumps(sent_events, default=str)
    assert PRIVATE_TEXT not in json.dumps(sent_events, default=str)


def test_llm_integrations_are_off(settings: Settings) -> None:
    # They would report provider errors (with their text) even when the fallback recovers.
    options = sentry_options(settings.model_copy(update={"sentry_dsn": FAKE_DSN}), "1.2.3")

    assert {LangchainIntegration, OpenAIIntegration} <= set(options["disabled_integrations"])
