"""Retrieval with the real FastEmbed model (TRD §13.2 item 4; FRD FR-36)."""

import asyncio
from uuid import UUID

import pytest

from app.config import Settings
from app.db import create_engine, create_sessionmaker
from app.services.citations import Hit
from app.services.embeddings import FastEmbedEmbedder
from app.services.ingestion import Ingestor
from app.services.retrieval import retrieve
from tests.db import run_sql
from tests.pdfs import text_pdf
from tests.tokens import USER_A, USER_B

pytestmark = pytest.mark.usefixtures("users")


@pytest.fixture(scope="module")
def real_embedder() -> FastEmbedEmbedder:
    from app.config import get_settings

    settings = get_settings()
    return FastEmbedEmbedder(settings.embedding_model, settings.fastembed_cache_dir)


def ingested_document(settings: Settings, embedder: FastEmbedEmbedder) -> UUID:
    doc_id = UUID(int=42)
    run_sql(
        settings,
        "insert into documents (id, user_id, title, original_filename, storage_path,"
        " file_size_bytes) values (:id, :u, 'Terms', 't.pdf', 'p', 1)",
        {"id": doc_id, "u": USER_A},
    )

    async def ingest() -> None:
        engine = create_engine(settings)
        try:
            await Ingestor(create_sessionmaker(engine), embedder, settings).ingest(
                doc_id, USER_A, text_pdf()
            )
        finally:
            await engine.dispose()

    asyncio.run(ingest())
    return doc_id


def search(
    settings: Settings, embedder: FastEmbedEmbedder, doc_id: UUID, question: str, user: UUID
) -> list[Hit]:
    async def run() -> list[Hit]:
        engine = create_engine(settings)
        try:
            async with create_sessionmaker(engine)() as session:
                return await retrieve(
                    session,
                    doc_id,
                    user,
                    embedder.embed_query(question),
                    settings.top_k,
                    settings.min_similarity,
                )
        finally:
            await engine.dispose()

    return asyncio.run(run())


@pytest.mark.parametrize(
    ("question", "page"),
    [
        ("How many days do I have to get my money back?", 1),
        ("Can I return something I downloaded?", 2),
        ("When can I contact customer service?", 3),
    ],
)
def test_retrieval_ranks_the_page_with_the_fact_first(
    settings: Settings, real_embedder: FastEmbedEmbedder, question: str, page: int
) -> None:
    doc_id = ingested_document(settings, real_embedder)

    hits = search(settings, real_embedder, doc_id, question, USER_A)

    assert hits[0].page == page
    assert hits == sorted(hits, key=lambda h: h.score, reverse=True)


def test_retrieval_never_returns_another_users_chunks(
    settings: Settings, real_embedder: FastEmbedEmbedder
) -> None:
    doc_id = ingested_document(settings, real_embedder)

    assert search(settings, real_embedder, doc_id, "refund window", USER_B) == []


def test_hits_below_the_threshold_are_dropped(
    settings: Settings, real_embedder: FastEmbedEmbedder
) -> None:
    doc_id = ingested_document(settings, real_embedder)
    strict = settings.model_copy(update={"min_similarity": 0.99})

    assert search(strict, real_embedder, doc_id, "refund window", USER_A) == []
