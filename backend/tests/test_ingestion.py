"""Ingestion (TRD §8.2, §13.2 items 2 and 3; FRD FR-14 to FR-16)."""

import asyncio
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import create_async_engine

from app.config import Settings
from app.db import create_engine, create_sessionmaker
from app.errors import MESSAGES, ErrorCode
from app.services.documents import sweep_all_stuck_documents
from app.services.ingestion import (
    MIN_CHUNK_CHARS,
    Ingestor,
    PageText,
    count_text_chars,
    extract_pages,
    split_pages,
)
from tests.db import run_sql
from tests.fakes import FakeEmbedder
from tests.pdfs import PAGE_FACTS, image_only_pdf, long_text_pdf, text_pdf
from tests.tokens import USER_A, USER_B, auth_header, make_token

A = auth_header(make_token(USER_A))


# --- pure logic -------------------------------------------------------------------------


def test_chunks_never_span_pages_and_keep_page_numbers() -> None:
    pages = [PageText(1, "alpha " * 300), PageText(2, "beta " * 300), PageText(3, "gamma " * 10)]

    chunks = split_pages(pages, chunk_size=200, chunk_overlap=40)

    for chunk in chunks:
        words = set(chunk.content.split())
        assert len(words) == 1, "a chunk mixes text from two pages"
        expected_page = {"alpha": 1, "beta": 2, "gamma": 3}[words.pop()]
        assert chunk.page_number == expected_page
    assert {c.page_number for c in chunks} == {1, 2, 3}


def test_chunk_indexes_are_sequential_across_pages() -> None:
    pages = [PageText(1, "alpha " * 300), PageText(2, "beta " * 300)]

    chunks = split_pages(pages, chunk_size=200, chunk_overlap=40)

    assert [c.chunk_index for c in chunks] == list(range(len(chunks)))


def test_chunks_respect_chunk_size() -> None:
    chunks = split_pages([PageText(1, "word " * 1000)], chunk_size=200, chunk_overlap=40)

    assert len(chunks) > 1
    assert all(len(c.content) <= 200 for c in chunks)


def test_tiny_chunks_like_lone_page_numbers_are_dropped() -> None:
    chunks = split_pages([PageText(1, "12"), PageText(2, "x" * MIN_CHUNK_CHARS)], 1000, 200)

    assert [c.page_number for c in chunks] == [2]


def test_extract_pages_numbers_pages_from_one() -> None:
    pages = extract_pages(text_pdf())

    assert [p.page_number for p in pages] == [1, 2, 3]
    assert pages[1].text == PAGE_FACTS[1]


def test_extract_pages_joins_hyphenated_line_breaks() -> None:
    pages = extract_pages(text_pdf(("The agree-\nment ends in May.",)))

    assert pages[0].text == "The agreement ends in May."


def test_count_text_chars_ignores_whitespace() -> None:
    assert count_text_chars([PageText(1, " a b\n"), PageText(2, "\tc ")]) == 3


# --- through the API, real Postgres -----------------------------------------------------


def upload(client: TestClient, data: bytes) -> Any:
    response = client.post(
        "/api/v1/documents", headers=A, files={"file": ("doc.pdf", data, "application/pdf")}
    )
    assert response.status_code == 202, response.text
    # TestClient runs background tasks before returning, so ingestion has finished here.
    return client.get(f"/api/v1/documents/{response.json()['id']}", headers=A).json()


@pytest.mark.usefixtures("users")
def test_upload_becomes_ready_with_chunks_on_the_right_pages(
    client: TestClient, settings: Settings
) -> None:
    document = upload(client, text_pdf())

    assert document["status"] == "ready"
    assert (document["page_count"], document["chunk_count"]) == (3, 3)
    rows = run_sql(
        settings,
        "select page_number, content, user_id, vector_dims(embedding) from chunks"
        " where document_id = :d order by chunk_index",
        {"d": document["id"]},
    )
    assert [(r[0], r[1]) for r in rows] == [(i + 1, fact) for i, fact in enumerate(PAGE_FACTS)]
    assert all(r[2] == USER_A and r[3] == 384 for r in rows)


@pytest.mark.usefixtures("users")
def test_long_pages_become_several_chunks_each_on_one_page(
    client: TestClient, settings: Settings
) -> None:
    document = upload(client, long_text_pdf())

    rows = run_sql(
        settings,
        "select page_number, content from chunks where document_id = :d",
        {"d": document["id"]},
    )
    assert document["chunk_count"] == len(rows) > 2
    for page_number, content in rows:
        other_page = 3 - page_number
        assert f"Page {other_page} " not in content


@pytest.mark.usefixtures("users")
def test_image_only_pdf_fails_with_no_text(client: TestClient, settings: Settings) -> None:
    document = upload(client, image_only_pdf())

    assert document["status"] == "failed"
    assert document["error_code"] == ErrorCode.NO_TEXT
    assert document["error_message"] == MESSAGES[ErrorCode.NO_TEXT]
    assert (
        run_sql(settings, "select 1 from chunks where document_id = :d", {"d": document["id"]})
        == []
    )


@pytest.mark.usefixtures("users")
def test_embedding_error_fails_with_processing_error_and_no_chunks(
    client: TestClient, embedder: FakeEmbedder, settings: Settings
) -> None:
    embedder.fail = True

    document = upload(client, text_pdf())

    assert document["status"] == "failed"
    assert document["error_code"] == ErrorCode.PROCESSING_ERROR
    assert (
        run_sql(settings, "select 1 from chunks where document_id = :d", {"d": document["id"]})
        == []
    )


@pytest.mark.usefixtures("users")
def test_embeddings_are_sent_in_batches_of_8(client: TestClient, embedder: FakeEmbedder) -> None:
    # A batch of 32 took FastEmbed ~390 MB over the model and OOM-killed a 512 MB container
    # (Render free tier, TRD §16.2); 8 adds ~100 MB at the same speed.
    document = upload(client, long_text_pdf(pages=12))

    assert document["chunk_count"] > 8
    assert embedder.calls == -(-document["chunk_count"] // 8)


@pytest.mark.usefixtures("users")
def test_startup_sweep_fails_stuck_documents_of_every_user(
    client: TestClient, settings: Settings
) -> None:
    ids = [upload(client, text_pdf())["id"]]
    b_doc = client.post(
        "/api/v1/documents",
        headers=auth_header(make_token(USER_B)),
        files={"file": ("b.pdf", text_pdf(), "application/pdf")},
    ).json()["id"]
    ids.append(b_doc)
    for doc_id in ids:
        run_sql(
            settings,
            "update documents set status = 'processing',"
            " created_at = now() - interval '11 minutes' where id = :id",
            {"id": doc_id},
        )

    async def sweep() -> int:
        engine = create_async_engine(settings.database_url.get_secret_value())
        try:
            async with create_sessionmaker(engine)() as session:
                return await sweep_all_stuck_documents(session, settings.processing_timeout_min)
        finally:
            await engine.dispose()

    assert asyncio.run(sweep()) >= 2
    statuses = run_sql(
        settings, "select status, error_code from documents where id = any(:ids)", {"ids": ids}
    )
    assert statuses == [("failed", "TIMEOUT"), ("failed", "TIMEOUT")]


# --- races with delete and the timeout sweep -------------------------------------------


def insert_document(settings: Settings, status: str, error_code: str | None = None) -> UUID:
    doc_id = uuid4()
    run_sql(
        settings,
        "insert into documents (id, user_id, title, original_filename, storage_path,"
        " file_size_bytes, status, error_code) values (:id, :u, 't', 't.pdf', 'p', 1,"
        " cast(:status as document_status), :code)",
        {"id": doc_id, "u": USER_A, "status": status, "code": error_code},
    )
    return doc_id


def run_ingestion(settings: Settings, document_id: UUID, embedder: FakeEmbedder) -> None:
    async def ingest() -> None:
        engine = create_engine(settings)
        try:
            ingestor = Ingestor(create_sessionmaker(engine), embedder, settings)
            await ingestor.ingest(document_id, USER_A, text_pdf())
        finally:
            await engine.dispose()

    asyncio.run(ingest())


@pytest.mark.usefixtures("users")
def test_document_deleted_during_ingestion_is_skipped_without_errors(
    settings: Settings, caplog: pytest.LogCaptureFixture
) -> None:
    doc_id = insert_document(settings, "processing")
    run_sql(settings, "delete from documents where id = :id", {"id": doc_id})

    run_ingestion(settings, doc_id, FakeEmbedder())

    assert run_sql(settings, "select 1 from chunks where document_id = :d", {"d": doc_id}) == []
    assert not [r for r in caplog.records if r.levelname == "ERROR"]


@pytest.mark.usefixtures("users")
def test_timed_out_document_stays_failed_when_ingestion_finishes_late(
    settings: Settings,
) -> None:
    doc_id = insert_document(settings, "failed", ErrorCode.TIMEOUT.value)

    run_ingestion(settings, doc_id, FakeEmbedder())

    rows = run_sql(
        settings, "select status, error_code from documents where id = :id", {"id": doc_id}
    )
    assert rows == [("failed", "TIMEOUT")]
    assert run_sql(settings, "select 1 from chunks where document_id = :d", {"d": doc_id}) == []


@pytest.mark.usefixtures("users")
def test_failure_after_timeout_does_not_overwrite_the_timeout(settings: Settings) -> None:
    doc_id = insert_document(settings, "failed", ErrorCode.TIMEOUT.value)
    embedder = FakeEmbedder()
    embedder.fail = True

    run_ingestion(settings, doc_id, embedder)

    rows = run_sql(settings, "select error_code from documents where id = :id", {"id": doc_id})
    assert rows == [("TIMEOUT",)]
