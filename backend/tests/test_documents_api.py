"""Documents API (TRD §7.4, FRD FR-10 to FR-20) with real Postgres and fake storage."""

from collections.abc import Callable, Iterator
from typing import Any
from uuid import UUID

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.config import Settings
from app.errors import MESSAGES, ErrorCode
from app.services.storage import object_path
from tests.db import run_sql
from tests.fakes import FakeStorage
from tests.pdfs import (
    CORRUPT_PDF,
    EMPTY_PDF,
    TEXT_FILE,
    blank_pages_pdf,
    encrypted_pdf,
    text_pdf,
)
from tests.tokens import USER_A, auth_header, make_token

pytestmark = pytest.mark.usefixtures("users")

A = auth_header(make_token(USER_A))


def upload(client: TestClient, data: bytes, filename: str = "Contract.pdf") -> Any:
    return client.post(
        "/api/v1/documents", headers=A, files={"file": (filename, data, "application/pdf")}
    )


def uploaded_id(client: TestClient, filename: str = "Contract.pdf") -> str:
    response = upload(client, text_pdf(), filename)
    assert response.status_code == 202, response.text
    doc_id: str = response.json()["id"]
    return doc_id


def client_with(app: FastAPI, settings: Settings, **overrides: Any) -> TestClient:
    app.state.settings = settings.model_copy(update=overrides)
    return TestClient(app)


def test_upload_returns_202_processing_document(client: TestClient, storage: FakeStorage) -> None:
    response = upload(client, text_pdf())

    assert response.status_code == 202
    body = response.json()
    assert body["status"] == "processing"
    assert body["title"] == "Contract"
    assert body["original_filename"] == "Contract.pdf"
    assert body["page_count"] == 3
    assert body["chunk_count"] == 0
    assert object_path(USER_A, UUID(body["id"])) in storage.objects


def test_upload_rejects_non_pdf_with_415(client: TestClient, storage: FakeStorage) -> None:
    response = upload(client, TEXT_FILE, "notes.pdf")

    assert response.status_code == 415
    assert response.json()["error"]["code"] == ErrorCode.NOT_A_PDF
    assert storage.objects == {}


@pytest.mark.parametrize(
    ("make_pdf", "code", "message"),
    [
        (
            encrypted_pdf,
            ErrorCode.PDF_ENCRYPTED,
            "This PDF is password-protected. Remove the password and try again.",
        ),
        (lambda: CORRUPT_PDF, ErrorCode.PDF_CORRUPT, "This PDF looks damaged and can't be opened."),
        (lambda: EMPTY_PDF, ErrorCode.EMPTY_PDF, "This PDF has no pages."),
        (
            lambda: blank_pages_pdf(201),
            ErrorCode.TOO_MANY_PAGES,
            "This PDF has 201 pages. The limit is 200.",
        ),
    ],
)
def test_upload_rejects_unreadable_pdf_with_422_and_stores_nothing(
    client: TestClient,
    storage: FakeStorage,
    settings: Settings,
    make_pdf: Callable[[], bytes],
    code: ErrorCode,
    message: str,
) -> None:
    response = upload(client, make_pdf())

    assert response.status_code == 422
    error = response.json()["error"]
    assert (error["code"], error["message"]) == (code, message)
    assert storage.objects == {}
    rows = run_sql(settings, "select 1 from documents where user_id = :u", {"u": USER_A})
    assert rows == []


def test_upload_rejects_file_over_size_limit(app: FastAPI, settings: Settings) -> None:
    big = b"%PDF-" + b"0" * (1024 * 1024)
    with client_with(app, settings, max_upload_mb=1) as client:
        response = upload(client, big)

    assert response.status_code == 413
    assert response.json()["error"]["message"] == "This file is larger than 1 MB."


def test_upload_without_file_is_validation_error(client: TestClient) -> None:
    response = client.post("/api/v1/documents", headers=A)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == ErrorCode.VALIDATION_ERROR


def test_upload_over_document_limit_is_403(app: FastAPI, settings: Settings) -> None:
    with client_with(app, settings, max_docs_per_user=1) as client:
        uploaded_id(client)
        response = upload(client, text_pdf())

    assert response.status_code == 403
    assert response.json()["error"] == {
        "code": "DOC_LIMIT_REACHED",
        "message": "You've reached 1 PDFs. Delete one to upload more.",
        "details": {},
    }


def test_upload_rate_limit_returns_429_with_retry_after(app: FastAPI, settings: Settings) -> None:
    with client_with(app, settings, upload_rate_limit="2/minute") as client:
        uploaded_id(client)
        uploaded_id(client)
        response = upload(client, text_pdf())

    assert response.status_code == 429
    assert response.json()["error"]["code"] == ErrorCode.RATE_LIMITED
    assert int(response.headers["Retry-After"]) >= 1


def test_storage_failure_on_upload_is_502_and_saves_no_row(
    client: TestClient, storage: FakeStorage, settings: Settings
) -> None:
    storage.fail_next = "upload"

    response = upload(client, text_pdf())

    assert response.status_code == 502
    assert response.json()["error"]["code"] == ErrorCode.STORAGE_ERROR
    rows = run_sql(settings, "select 1 from documents where user_id = :u", {"u": USER_A})
    assert rows == []


def test_list_returns_newest_first(client: TestClient) -> None:
    first = uploaded_id(client, "first.pdf")
    second = uploaded_id(client, "second.pdf")

    items = client.get("/api/v1/documents", headers=A).json()["items"]

    assert [item["id"] for item in items] == [second, first]


def test_list_filters_by_title_case_insensitively(client: TestClient) -> None:
    uploaded_id(client, "Rental Contract.pdf")
    uploaded_id(client, "Lecture notes.pdf")

    items = client.get("/api/v1/documents", headers=A, params={"q": "CONTRACT"}).json()["items"]

    assert [item["title"] for item in items] == ["Rental Contract"]


def test_list_search_treats_wildcards_literally(client: TestClient) -> None:
    uploaded_id(client, "plain.pdf")

    items = client.get("/api/v1/documents", headers=A, params={"q": "%"}).json()["items"]

    assert items == []


def test_list_marks_documents_stuck_in_processing_as_timed_out(
    client: TestClient, settings: Settings
) -> None:
    doc_id = uploaded_id(client)
    run_sql(
        settings,
        "update documents set status = 'processing', created_at = now() - interval '11 minutes'"
        " where id = :id",
        {"id": doc_id},
    )

    item = client.get("/api/v1/documents", headers=A).json()["items"][0]

    assert item["status"] == "failed"
    assert item["error_code"] == "TIMEOUT"
    assert item["error_message"] == MESSAGES[ErrorCode.TIMEOUT]


def test_get_returns_the_document(client: TestClient) -> None:
    doc_id = uploaded_id(client)

    response = client.get(f"/api/v1/documents/{doc_id}", headers=A)

    assert response.status_code == 200
    assert response.json()["id"] == doc_id


def test_get_unknown_document_is_404(client: TestClient) -> None:
    response = client.get(f"/api/v1/documents/{UUID(int=1)}", headers=A)

    assert response.status_code == 404
    assert response.json()["error"]["code"] == ErrorCode.NOT_FOUND


def test_rename_trims_and_saves_title(client: TestClient) -> None:
    doc_id = uploaded_id(client)

    response = client.patch(
        f"/api/v1/documents/{doc_id}", headers=A, json={"title": "  New name  "}
    )

    assert response.status_code == 200
    assert response.json()["title"] == "New name"
    assert response.json()["updated_at"] >= response.json()["created_at"]


@pytest.mark.parametrize("title", ["", "   ", "x" * 121])
def test_rename_rejects_bad_titles(client: TestClient, title: str) -> None:
    doc_id = uploaded_id(client)

    response = client.patch(f"/api/v1/documents/{doc_id}", headers=A, json={"title": title})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == ErrorCode.VALIDATION_ERROR


def test_file_returns_signed_url(client: TestClient) -> None:
    doc_id = uploaded_id(client)

    response = client.get(f"/api/v1/documents/{doc_id}/file", headers=A)

    assert response.status_code == 200
    assert response.json()["expires_in"] == 3600
    assert f"{USER_A}/{doc_id}.pdf" in response.json()["url"]


def test_file_for_failed_document_is_409(client: TestClient, settings: Settings) -> None:
    doc_id = uploaded_id(client)
    run_sql(settings, "update documents set status = 'failed' where id = :id", {"id": doc_id})

    response = client.get(f"/api/v1/documents/{doc_id}/file", headers=A)

    assert response.status_code == 409
    assert response.json()["error"]["code"] == ErrorCode.DOCUMENT_NOT_READY


def test_delete_with_storage_failure_is_502_and_keeps_the_row(
    client: TestClient, storage: FakeStorage
) -> None:
    doc_id = uploaded_id(client)
    storage.fail_next = "remove"

    response = client.delete(f"/api/v1/documents/{doc_id}", headers=A)

    assert response.status_code == 502
    assert client.get(f"/api/v1/documents/{doc_id}", headers=A).status_code == 200


def test_delete_succeeds_when_storage_object_is_already_gone(
    client: TestClient, storage: FakeStorage
) -> None:
    doc_id = uploaded_id(client)
    storage.objects.clear()

    response = client.delete(f"/api/v1/documents/{doc_id}", headers=A)

    assert response.status_code == 204


def test_deleted_document_no_longer_counts_toward_the_limit(
    app: FastAPI, settings: Settings
) -> None:
    with client_with(app, settings, max_docs_per_user=1) as client:
        doc_id = uploaded_id(client)
        client.delete(f"/api/v1/documents/{doc_id}", headers=A)

        response = upload(client, text_pdf())

    assert response.status_code == 202


def test_oversized_upload_is_rejected_before_auth_or_parsing(
    app: FastAPI, settings: Settings
) -> None:
    body = b"0" * (1024 * 1024 + 128 * 1024)
    with client_with(app, settings, max_upload_mb=1) as client:
        response = client.post(
            "/api/v1/documents",
            content=body,
            headers={"Content-Type": "multipart/form-data; boundary=x"},
        )

    assert response.status_code == 413
    assert response.json()["error"]["code"] == ErrorCode.FILE_TOO_LARGE
    assert "X-Request-ID" in response.headers


def test_upload_without_content_length_is_refused(client: TestClient) -> None:
    def chunks() -> Iterator[bytes]:
        yield b"--x\r\n"

    response = client.post(
        "/api/v1/documents",
        headers={**A, "Content-Type": "multipart/form-data; boundary=x"},
        content=chunks(),
    )

    assert response.status_code == 411
    assert response.json()["error"]["code"] == ErrorCode.VALIDATION_ERROR
