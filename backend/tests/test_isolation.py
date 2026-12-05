"""User isolation and clean delete (TRD §13.2 items 10 and 11, FRD FR-07, FR-19)."""

from typing import Any
from uuid import UUID

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.errors import ErrorCode
from app.services.storage import object_path
from tests.db import run_sql
from tests.fakes import FakeStorage
from tests.pdfs import text_pdf
from tests.tokens import USER_A, USER_B, auth_header, make_token

pytestmark = pytest.mark.usefixtures("users")

A = auth_header(make_token(USER_A))
B = auth_header(make_token(USER_B))


def upload_as_a(client: TestClient) -> str:
    response = client.post(
        "/api/v1/documents", headers=A, files={"file": ("a.pdf", text_pdf(), "application/pdf")}
    )
    assert response.status_code == 202, response.text
    doc_id: str = response.json()["id"]
    return doc_id


@pytest.mark.parametrize(
    ("method", "suffix", "body"),
    [
        ("GET", "", None),
        ("PATCH", "", {"title": "stolen"}),
        ("DELETE", "", None),
        ("GET", "/file", None),
        ("GET", "/messages", None),
        ("DELETE", "/messages", None),
        ("POST", "/messages", {"content": "What does it say?"}),
    ],
)
def test_user_b_gets_404_on_user_a_document(
    client: TestClient, method: str, suffix: str, body: dict[str, Any] | None
) -> None:
    doc_id = upload_as_a(client)

    response = client.request(method, f"/api/v1/documents/{doc_id}{suffix}", headers=B, json=body)

    assert response.status_code == 404
    assert response.json()["error"]["code"] == ErrorCode.NOT_FOUND
    still_there = client.get(f"/api/v1/documents/{doc_id}", headers=A).json()
    assert still_there["title"] == "a"


def test_user_b_does_not_see_user_a_documents_in_list(client: TestClient) -> None:
    upload_as_a(client)

    response = client.get("/api/v1/documents", headers=B)

    assert response.json()["items"] == []


def test_delete_removes_storage_object_chunks_and_messages(
    client: TestClient, storage: FakeStorage, settings: Settings
) -> None:
    doc_id = upload_as_a(client)
    params = {"d": doc_id, "u": USER_A}
    # Ingestion already stored this document's chunks; add a chat message as well.
    assert run_sql(settings, "select 1 from chunks where document_id = :d", params) != []
    run_sql(
        settings,
        "insert into messages (document_id, user_id, role, content) values (:d, :u, 'user', 'q')",
        params,
    )

    response = client.delete(f"/api/v1/documents/{doc_id}", headers=A)

    assert response.status_code == 204
    assert object_path(USER_A, UUID(doc_id)) not in storage.objects
    assert run_sql(settings, "select 1 from documents where id = :d", params) == []
    assert run_sql(settings, "select 1 from chunks where document_id = :d", params) == []
    assert run_sql(settings, "select 1 from messages where document_id = :d", params) == []
