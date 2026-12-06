"""PDF ingestion: extract → split per page → embed → store (TRD §8.2, FRD FR-14, FR-15).

Runs in FastAPI BackgroundTasks after the upload returns 202, one document at a time
(D7: the semaphore caps RAM on the free server).
"""

import asyncio
import logging
import re
import time
from collections.abc import Iterator
from dataclasses import dataclass
from uuid import UUID

import pymupdf
from langchain_text_splitters import RecursiveCharacterTextSplitter
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.config import Settings
from app.errors import MESSAGES, ErrorCode
from app.services.embeddings import Embedder, to_pgvector

logger = logging.getLogger(__name__)

SEPARATORS = ["\n\n", "\n", ". ", "? ", "! ", "; ", ", ", " ", ""]
MIN_CHUNK_CHARS = 30  # non-whitespace; drops lone page numbers and headers (TRD §8.1)
MIN_DOCUMENT_TEXT_CHARS = 100  # below this the PDF is treated as scanned (FR-14)
# FastEmbed's working memory grows with the batch: 32 chunks added ~390 MB and OOM-killed the
# 512 MB Render free instance (TRD §16.2); 8 adds ~100 MB at the same speed (measured 2026-12-06).
EMBEDDING_BATCH_SIZE = 8
CHARS_PER_TOKEN = 4

_HYPHENATED_BREAK = re.compile(r"-\n(?=[a-z])")
_SPACES = re.compile(r"[ \t]+")
_BLANK_LINES = re.compile(r"\n{3,}")
_WHITESPACE = re.compile(r"\s")


@dataclass(frozen=True)
class PageText:
    page_number: int  # 1-based
    text: str


@dataclass(frozen=True)
class ChunkDraft:
    chunk_index: int
    page_number: int
    content: str


def _clean(raw: str) -> str:
    joined = _HYPHENATED_BREAK.sub("", raw)
    return _BLANK_LINES.sub("\n\n", _SPACES.sub(" ", joined)).strip()


def extract_pages(pdf_bytes: bytes) -> list[PageText]:
    """CPU-bound: call through asyncio.to_thread."""
    with pymupdf.open(stream=pdf_bytes, filetype="pdf") as doc:
        return [
            PageText(number, _clean(page.get_text("text", sort=True)))
            for number, page in enumerate(doc, start=1)
        ]


def count_text_chars(pages: list[PageText]) -> int:
    return sum(len(_WHITESPACE.sub("", page.text)) for page in pages)


def split_pages(pages: list[PageText], chunk_size: int, chunk_overlap: int) -> list[ChunkDraft]:
    """Splits each page on its own, so every chunk has exactly one page number (D5)."""
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size, chunk_overlap=chunk_overlap, separators=SEPARATORS
    )
    drafts: list[ChunkDraft] = []
    for page in pages:
        for piece in splitter.split_text(page.text):
            content = piece.strip()
            if len(_WHITESPACE.sub("", content)) >= MIN_CHUNK_CHARS:
                drafts.append(ChunkDraft(len(drafts), page.page_number, content))
    return drafts


def _batches(items: list[str], size: int) -> Iterator[list[str]]:
    for start in range(0, len(items), size):
        yield items[start : start + size]


_INSERT_CHUNK_SQL = text(
    """
    insert into public.chunks
      (document_id, user_id, chunk_index, page_number, content, token_estimate, embedding)
    values
      (:document_id, :user_id, :chunk_index, :page_number, :content, :token_estimate,
       cast(:embedding as extensions.vector))
    """
)

# Locks the row until commit, so a delete waits for us instead of racing the inserts, and
# confirms nothing else (delete, timeout sweep) has changed the document meanwhile.
_LOCK_IF_PROCESSING_SQL = text(
    """
    select 1 from public.documents
    where id = :document_id and user_id = :user_id and status = 'processing'
    for update
    """
)

_MARK_READY_SQL = text(
    """
    update public.documents
    set status = 'ready', chunk_count = :chunk_count, page_count = :page_count,
        error_code = null, error_message = null
    where id = :document_id and user_id = :user_id
    """
)

_MARK_FAILED_SQL = text(
    """
    update public.documents
    set status = 'failed', error_code = :error_code, error_message = :error_message
    where id = :document_id and user_id = :user_id and status = 'processing'
    """
)


class Ingestor:
    """Owns what ingestion needs; created once per app (TRD §8.2)."""

    def __init__(
        self,
        sessionmaker: async_sessionmaker[AsyncSession],
        embedder: Embedder,
        settings: Settings,
    ) -> None:
        self._sessionmaker = sessionmaker
        self._embedder = embedder
        self._settings = settings
        self._semaphore = asyncio.Semaphore(1)

    async def ingest(self, document_id: UUID, user_id: UUID, pdf_bytes: bytes) -> None:
        async with self._semaphore:
            started = time.perf_counter()
            try:
                await self._ingest(document_id, user_id, pdf_bytes, started)
            # Background-task boundary: nothing above us would catch this, and the user
            # must see `failed` rather than a document stuck in `processing` (FR-15).
            except Exception:
                logger.exception("ingestion: failed for document %s", document_id)
                await self._mark_failed_quietly(document_id, user_id)

    async def _ingest(
        self, document_id: UUID, user_id: UUID, pdf_bytes: bytes, started: float
    ) -> None:
        pages = await asyncio.to_thread(extract_pages, pdf_bytes)
        page_count = len(pages)
        if count_text_chars(pages) < MIN_DOCUMENT_TEXT_CHARS:
            logger.info("ingestion: document %s has no text", document_id)
            await self._mark_failed(document_id, user_id, ErrorCode.NO_TEXT)
            return

        drafts = await asyncio.to_thread(
            split_pages, pages, self._settings.chunk_size, self._settings.chunk_overlap
        )
        del pages  # free the page text before embedding (512 MB server, D6)
        # Keep only the compact pgvector text form per batch, not lists of Python floats.
        vectors: list[str] = []
        for batch in _batches([d.content for d in drafts], EMBEDDING_BATCH_SIZE):
            embedded = await asyncio.to_thread(self._embedder.embed_documents, batch)
            vectors.extend(to_pgvector(vector) for vector in embedded)

        # One transaction: either every chunk plus `ready`, or nothing (no partial chunks).
        async with self._sessionmaker() as session, session.begin():
            ids = {"document_id": document_id, "user_id": user_id}
            if (await session.execute(_LOCK_IF_PROCESSING_SQL, ids)).first() is None:
                # Deleted by the user, or already marked TIMEOUT: they were told to
                # re-upload, so it stays failed rather than turning ready later (FR-16).
                logger.info("ingestion: document %s no longer processing, skipped", document_id)
                return
            await session.execute(
                _INSERT_CHUNK_SQL,
                [
                    {
                        "document_id": document_id,
                        "user_id": user_id,
                        "chunk_index": draft.chunk_index,
                        "page_number": draft.page_number,
                        "content": draft.content,
                        "token_estimate": len(draft.content) // CHARS_PER_TOKEN,
                        "embedding": vector,
                    }
                    for draft, vector in zip(drafts, vectors, strict=True)
                ],
            )
            await session.execute(
                _MARK_READY_SQL,
                {
                    "document_id": document_id,
                    "user_id": user_id,
                    "chunk_count": len(drafts),
                    "page_count": page_count,
                },
            )
        logger.info(
            "ingestion: document %s ready, %s pages, %s chunks, %.1f s",
            document_id,
            page_count,
            len(drafts),
            time.perf_counter() - started,
        )

    async def _mark_failed_quietly(self, document_id: UUID, user_id: UUID) -> None:
        """If even this fails (DB down), the startup/list sweep marks it TIMEOUT later."""
        try:
            await self._mark_failed(document_id, user_id, ErrorCode.PROCESSING_ERROR)
        except SQLAlchemyError:
            logger.exception("ingestion: could not mark document %s failed", document_id)

    async def _mark_failed(self, document_id: UUID, user_id: UUID, code: ErrorCode) -> None:
        # Only a document still processing: never overwrite an earlier TIMEOUT.
        async with self._sessionmaker() as session, session.begin():
            await session.execute(
                _MARK_FAILED_SQL,
                {
                    "document_id": document_id,
                    "user_id": user_id,
                    "error_code": code.value,
                    "error_message": MESSAGES[code],
                },
            )
