"""Chat API (TRD §7.5, §7.6, §8.5, §13.2 items 5, 7, 8, 9) with a fake LLM and real Postgres."""

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.deps import get_storage
from app.errors import MESSAGES, ErrorCode
from app.main import create_app
from app.services.prompts import NOT_FOUND_TEXT
from tests.db import run_sql
from tests.fakes import FakeEmbedder, FakeLlm, FakeStorage
from tests.pdfs import text_pdf
from tests.sse import answer_text, parse_sse
from tests.tokens import USER_A, auth_header, make_token

pytestmark = pytest.mark.usefixtures("users")

A = auth_header(make_token(USER_A))


@pytest.fixture
def make_client(settings: Settings, embedder: FakeEmbedder, llm: FakeLlm) -> Iterator[Any]:
    """A client whose app was built with these setting overrides (the chat service reads
    settings once, at startup)."""
    clients: list[TestClient] = []

    def build(**overrides: Any) -> TestClient:
        app = create_app(settings.model_copy(update=overrides), embedder, llm)  # type: ignore[arg-type]
        app.dependency_overrides[get_storage] = FakeStorage
        client = TestClient(app)
        client.__enter__()
        clients.append(client)
        return client

    yield build
    for client in clients:
        client.__exit__(None, None, None)


def ready_document(client: TestClient) -> str:
    response = client.post(
        "/api/v1/documents", headers=A, files={"file": ("terms.pdf", text_pdf(), "application/pdf")}
    )
    doc_id: str = response.json()["id"]
    assert client.get(f"/api/v1/documents/{doc_id}", headers=A).json()["status"] == "ready"
    return doc_id


def ask(
    client: TestClient,
    doc_id: str,
    content: str = "How long is the refund window?",
    retry_of: str | None = None,
) -> Any:
    return client.post(
        f"/api/v1/documents/{doc_id}/messages",
        headers=A,
        json={"content": content, "retry_of": retry_of},
    )


def history(client: TestClient, doc_id: str, **params: Any) -> Any:
    return client.get(f"/api/v1/documents/{doc_id}/messages", headers=A, params=params).json()


# --- the stream ------------------------------------------------------------------------


def test_stream_events_come_in_order_start_tokens_citations_done(make_client: Any) -> None:
    client = make_client()
    doc_id = ready_document(client)

    response = ask(client, doc_id)

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    assert response.headers["cache-control"] == "no-cache"
    events = parse_sse(response.text)
    names = [name for name, _ in events]
    assert names[0] == "start" and names[-2:] == ["citations", "done"]
    assert set(names[1:-2]) == {"token"} and len(names) > 4
    assert answer_text(events) == "The refund window is 30 days [p. 1]."
    assert events[-1][1]["usage"] == {"messages_today": 1, "messages_limit": 50}


def test_citations_are_the_cited_pages_and_are_saved(make_client: Any) -> None:
    client = make_client()
    doc_id = ready_document(client)

    events = parse_sse(ask(client, doc_id).text)

    citations = dict(events)["citations"]["citations"]
    assert [c["page"] for c in citations] == [1]
    assert citations[0]["snippet"] == "The refund window is 30 days from the date of purchase."
    saved = history(client, doc_id)["items"]
    assert [m["role"] for m in saved] == ["user", "assistant"]
    assert saved[1]["citations"] == citations and saved[1]["status"] == "complete"


def test_below_threshold_returns_not_found_without_calling_the_llm(
    make_client: Any, llm: FakeLlm
) -> None:
    client = make_client(min_similarity=1.01)
    doc_id = ready_document(client)

    events = parse_sse(ask(client, doc_id, "What's the weather today?").text)

    assert answer_text(events) == NOT_FOUND_TEXT
    assert dict(events)["citations"] == {"citations": []}
    assert llm.calls == []


def test_fallback_provider_answers_when_primary_fails(make_client: Any, llm: FakeLlm) -> None:
    llm.down = {"ollama"}
    client = make_client(llm_fallback_provider="openrouter")
    doc_id = ready_document(client)

    events = parse_sse(ask(client, doc_id).text)

    assert answer_text(events) == "OpenRouter says 30 days [p. 1]."
    assert llm.answer_calls == ["ollama", "openrouter"]


def test_all_providers_down_sends_llm_unavailable_and_saves_error(
    make_client: Any, llm: FakeLlm
) -> None:
    llm.down = {"ollama", "openrouter"}
    client = make_client(llm_fallback_provider="openrouter")
    doc_id = ready_document(client)

    events = parse_sse(ask(client, doc_id).text)

    assert [name for name, _ in events] == ["start", "error"]
    assert events[1][1] == {
        "code": "LLM_UNAVAILABLE",
        "message": MESSAGES[ErrorCode.LLM_UNAVAILABLE],
    }
    assert history(client, doc_id)["items"][-1]["status"] == "error"


def test_follow_up_question_is_rewritten_but_original_is_saved(
    make_client: Any, llm: FakeLlm
) -> None:
    client = make_client()
    doc_id = ready_document(client)
    ask(client, doc_id)
    assert llm.rewrite_calls == []  # no history yet, no rewrite

    ask(client, doc_id, "Does it apply to digital goods?")

    assert llm.rewrite_calls == ["ollama"]
    assert history(client, doc_id)["items"][2]["content"] == "Does it apply to digital goods?"


# --- checks before the stream ----------------------------------------------------------


def test_question_too_long_is_rejected_before_streaming(make_client: Any) -> None:
    client = make_client()
    doc_id = ready_document(client)

    response = ask(client, doc_id, "x" * 1001)

    assert response.status_code == 422
    assert response.json()["error"] == {
        "code": "QUESTION_TOO_LONG",
        "message": "Questions can be up to 1,000 characters.",
        "details": {},
    }


def test_blank_question_is_a_validation_error(make_client: Any) -> None:
    client = make_client()
    doc_id = ready_document(client)

    response = ask(client, doc_id, "   ")

    assert response.json()["error"]["code"] == ErrorCode.VALIDATION_ERROR


def test_document_not_ready_is_409(make_client: Any, settings: Settings) -> None:
    client = make_client()
    doc_id = ready_document(client)
    run_sql(settings, "update documents set status = 'processing' where id = :id", {"id": doc_id})

    response = ask(client, doc_id)

    assert response.status_code == 409
    assert response.json()["error"]["code"] == ErrorCode.DOCUMENT_NOT_READY


def test_daily_limit_returns_429_and_does_not_save_the_question(make_client: Any) -> None:
    client = make_client(daily_message_limit=1)
    doc_id = ready_document(client)
    ask(client, doc_id)

    response = ask(client, doc_id, "Second question?")

    assert response.status_code == 429
    assert response.json()["error"]["message"] == (
        "You've reached today's limit of 1 questions. It resets at midnight UTC."
    )
    assert len(history(client, doc_id)["items"]) == 2


def test_chat_rate_limit_returns_429_with_retry_after(make_client: Any) -> None:
    client = make_client(chat_rate_limit="2/minute")
    doc_id = ready_document(client)
    ask(client, doc_id)
    ask(client, doc_id)

    response = ask(client, doc_id)

    assert response.status_code == 429
    assert response.json()["error"]["code"] == ErrorCode.RATE_LIMITED
    assert "Retry-After" in response.headers


# --- retry (FR-33) ---------------------------------------------------------------------


def test_retry_does_not_count_again_or_duplicate_the_question(
    make_client: Any, llm: FakeLlm
) -> None:
    llm.down = {"ollama"}
    client = make_client()
    doc_id = ready_document(client)
    failed = parse_sse(ask(client, doc_id).text)
    user_message_id = failed[0][1]["user_message_id"]
    llm.down = set()

    events = parse_sse(ask(client, doc_id, "ignored on retry", retry_of=user_message_id).text)

    assert events[-1][1]["usage"]["messages_today"] == 1
    items = history(client, doc_id)["items"]
    assert [(m["role"], m["status"]) for m in items] == [
        ("user", "complete"),
        ("assistant", "complete"),
    ]
    assert items[0]["content"] == "How long is the refund window?"


def test_retry_of_an_answered_question_is_rejected(make_client: Any) -> None:
    client = make_client()
    doc_id = ready_document(client)
    user_message_id = parse_sse(ask(client, doc_id).text)[0][1]["user_message_id"]

    response = ask(client, doc_id, "again", retry_of=user_message_id)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == ErrorCode.VALIDATION_ERROR


def test_retry_of_unknown_message_is_404(make_client: Any) -> None:
    client = make_client()
    doc_id = ready_document(client)

    response = ask(client, doc_id, "q", retry_of="00000000-0000-4000-8000-000000000999")

    assert response.status_code == 404


# --- history and clear (FR-42, FR-43) --------------------------------------------------


def test_history_pages_newest_first_but_returns_each_page_oldest_first(make_client: Any) -> None:
    client = make_client()
    doc_id = ready_document(client)
    for n in range(3):
        ask(client, doc_id, f"Question {n}?")

    page = history(client, doc_id, limit=4)
    older = history(client, doc_id, limit=4, before=page["items"][0]["id"])

    assert [m["content"] for m in page["items"] if m["role"] == "user"] == [
        "Question 1?",
        "Question 2?",
    ]
    assert page["has_more"] is True
    assert [m["content"] for m in older["items"] if m["role"] == "user"] == ["Question 0?"]
    assert older["has_more"] is False
    roles = [m["role"] for m in older["items"] + page["items"]]
    assert roles == ["user", "assistant"] * 3


def test_clear_chat_removes_messages_but_keeps_document_and_count(make_client: Any) -> None:
    client = make_client()
    doc_id = ready_document(client)
    ask(client, doc_id)

    response = client.delete(f"/api/v1/documents/{doc_id}/messages", headers=A)

    assert response.status_code == 204
    assert history(client, doc_id)["items"] == []
    assert client.get(f"/api/v1/documents/{doc_id}", headers=A).json()["status"] == "ready"
    assert client.get("/api/v1/me/usage", headers=A).json()["messages_today"] == 1


def test_usage_reports_documents_and_questions(make_client: Any) -> None:
    client = make_client()
    doc_id = ready_document(client)
    ask(client, doc_id)

    usage = client.get("/api/v1/me/usage", headers=A).json()

    assert {k: usage[k] for k in usage if k != "resets_at"} == {
        "documents_used": 1,
        "documents_limit": 10,
        "messages_today": 1,
        "messages_limit": 50,
    }
    assert usage["resets_at"].endswith("T00:00:00Z")


def test_retry_while_an_answer_is_still_streaming_is_rejected(
    make_client: Any, settings: Settings
) -> None:
    client = make_client()
    doc_id = ready_document(client)
    user_message_id = parse_sse(ask(client, doc_id).text)[0][1]["user_message_id"]
    run_sql(  # make the reply look like a placeholder that is still being written
        settings,
        "update messages set status = 'error', content = '', latency_ms = null"
        " where reply_to = :id",
        {"id": user_message_id},
    )

    response = ask(client, doc_id, "again", retry_of=user_message_id)

    assert response.status_code == 422
    assert response.json()["error"]["details"] == {"retry_of": "still answering"}


def test_retry_of_a_stopped_answer_is_rejected(make_client: Any, settings: Settings) -> None:
    client = make_client()
    doc_id = ready_document(client)
    user_message_id = parse_sse(ask(client, doc_id).text)[0][1]["user_message_id"]
    run_sql(
        settings,
        "update messages set status = 'stopped' where reply_to = :id",
        {"id": user_message_id},
    )

    response = ask(client, doc_id, "again", retry_of=user_message_id)

    assert response.status_code == 422


def test_history_hides_a_reply_that_is_still_being_written(
    make_client: Any, settings: Settings
) -> None:
    client = make_client()
    doc_id = ready_document(client)
    user_message_id = parse_sse(ask(client, doc_id).text)[0][1]["user_message_id"]
    run_sql(
        settings,
        "update messages set status = 'error', content = '', latency_ms = null"
        " where reply_to = :id",
        {"id": user_message_id},
    )

    assert [m["role"] for m in history(client, doc_id)["items"]] == ["user"]


def test_history_shows_an_abandoned_reply_as_failed_so_it_can_be_retried(
    make_client: Any, settings: Settings
) -> None:
    # A placeholder whose stream never finished (server restarted mid-answer) and is older
    # than the in-flight grace period: it must show as "error", or the question would sit in
    # history with no answer and no Retry (FRD §4.4).
    client = make_client()
    doc_id = ready_document(client)
    user_message_id = parse_sse(ask(client, doc_id).text)[0][1]["user_message_id"]
    run_sql(
        settings,
        "update messages set status = 'error', content = '', latency_ms = null,"
        " created_at = now() - interval '1 hour' where reply_to = :id",
        {"id": user_message_id},
    )
    run_sql(
        settings,
        "update messages set created_at = now() - interval '61 minutes' where id = :id",
        {"id": user_message_id},
    )

    items = history(client, doc_id)["items"]

    assert [(m["role"], m["status"]) for m in items] == [
        ("user", "complete"),
        ("assistant", "error"),
    ]
    retried = ask(client, doc_id, "again", retry_of=user_message_id)
    assert retried.status_code == 200
