"""Error tracking with Sentry (TRD §13.1), off unless SENTRY_DSN is set."""

import logging
from typing import Any

import sentry_sdk
from sentry_sdk.integrations.langchain import LangchainIntegration
from sentry_sdk.integrations.logging import LoggingIntegration
from sentry_sdk.integrations.openai import OpenAIIntegration

from app.config import Settings

logger = logging.getLogger(__name__)

TRACES_SAMPLE_RATE = 0.1

# TRD §12: PDF text, questions and answers must never leave in an error report. They can sit in
# request bodies, LLM inputs/outputs, SQL parameters and local variables, so none are collected.
PRIVATE_DATA_COLLECTION: dict[str, Any] = {
    "user_info": False,
    "http_bodies": [],
    "gen_ai": {"inputs": False, "outputs": False},
    "database_query_data": False,
    "stack_frame_variables": False,
}

# Exception messages can quote user text (a provider's moderation error echoes the flagged input),
# so only the exception type and stack are sent.
REDACTED_MESSAGE = "[message removed: may contain user text]"


def scrub_event(event: dict[str, Any], _hint: dict[str, Any]) -> dict[str, Any]:
    for exception in event.get("exception", {}).get("values", []):
        exception["value"] = REDACTED_MESSAGE
    logentry = event.get("logentry")
    if logentry:
        logentry["params"] = []
        logentry.pop("formatted", None)
    return event


def sentry_options(settings: Settings, release: str) -> dict[str, Any]:
    return {
        "dsn": settings.sentry_dsn,
        "environment": settings.env,
        "release": release,
        "traces_sample_rate": TRACES_SAMPLE_RATE,
        "data_collection": PRIVATE_DATA_COLLECTION,
        "before_send": scrub_event,
        # These auto-enabled integrations report every failed LLM call, even ones the fallback
        # handles, with the provider's error text; LangSmith already traces these calls.
        "disabled_integrations": [LangchainIntegration, OpenAIIntegration],
        # The request middleware turns crashes into INTERNAL_ERROR and logs them with
        # logger.exception, so the error report comes from that log line. Our logs hold only ids,
        # lengths and timings (TRD §12): WARNING and up also go to Sentry Logs, and INFO and up
        # ride along as breadcrumbs.
        "integrations": [LoggingIntegration(level=logging.WARNING, event_level=logging.ERROR)],
    }


def init_sentry(settings: Settings, release: str) -> bool:
    """Returns whether Sentry was started."""
    if not settings.sentry_dsn:
        return False
    sentry_sdk.init(**sentry_options(settings, release))
    logger.info("sentry: enabled (environment=%s)", settings.env)
    return True
