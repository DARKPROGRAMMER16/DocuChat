"""Document upload, list, rename, delete and file links (TRD §7.4, FRD FR-07 to FR-20).

Every query filters by the verified user's id; other users' documents are NOT_FOUND (FR-07).
"""

import asyncio
import logging
from uuid import UUID, uuid4

from fastapi import UploadFile
from sqlalchemy import delete, func, select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings
from app.errors import MESSAGES, AppError, ErrorCode
from app.models import Document
from app.services.pdf import check_size, count_pages, title_from_filename
from app.services.storage import PdfStorage, object_path

logger = logging.getLogger(__name__)

MAX_FILENAME_CHARS = 255

# FR-16 (TRD §5.3), scoped to one user because it runs on that user's list request.
_SWEEP_STUCK_SQL = text(
    """
    update public.documents
    set status = 'failed', error_code = :error_code, error_message = :error_message
    where user_id = :user_id
      and status = 'processing'
      and created_at < now() - make_interval(mins => :timeout_min)
    """
)


# Startup variant for every user (FR-16): a restart kills in-flight ingestion tasks.
# The only documents query without a user_id filter; it runs with no request user.
_SWEEP_ALL_STUCK_SQL = text(
    """
    update public.documents
    set status = 'failed', error_code = :error_code, error_message = :error_message
    where status = 'processing'
      and created_at < now() - make_interval(mins => :timeout_min)
    """
)


async def sweep_all_stuck_documents(session: AsyncSession, timeout_min: int) -> int:
    result = await session.execute(
        _SWEEP_ALL_STUCK_SQL,
        {
            "timeout_min": timeout_min,
            "error_code": ErrorCode.TIMEOUT.value,
            "error_message": MESSAGES[ErrorCode.TIMEOUT],
        },
    )
    await session.commit()
    swept: int = getattr(result, "rowcount", 0)
    return swept


async def sweep_stuck_documents(session: AsyncSession, user_id: UUID, timeout_min: int) -> None:
    await session.execute(
        _SWEEP_STUCK_SQL,
        {
            "user_id": user_id,
            "timeout_min": timeout_min,
            "error_code": ErrorCode.TIMEOUT.value,
            "error_message": MESSAGES[ErrorCode.TIMEOUT],
        },
    )
    await session.commit()


# Transaction-scoped: released on commit or rollback.
_LOCK_USER_UPLOADS_SQL = text("select pg_advisory_xact_lock(hashtextextended(:user_id, 0))")


def _escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


async def list_documents(
    session: AsyncSession, user_id: UUID, query: str | None, settings: Settings
) -> list[Document]:
    await sweep_stuck_documents(session, user_id, settings.processing_timeout_min)
    stmt = select(Document).where(Document.user_id == user_id)
    if query and query.strip():
        pattern = f"%{_escape_like(query.strip())}%"
        stmt = stmt.where(Document.title.ilike(pattern, escape="\\"))
    stmt = stmt.order_by(Document.created_at.desc(), Document.id)
    return list((await session.scalars(stmt)).all())


async def get_owned_document(session: AsyncSession, user_id: UUID, document_id: UUID) -> Document:
    document = await session.scalar(
        select(Document).where(Document.id == document_id, Document.user_id == user_id)
    )
    if document is None:
        raise AppError(ErrorCode.NOT_FOUND, 404)
    return document


async def _check_document_limit(session: AsyncSession, user_id: UUID, limit: int) -> None:
    """Holds a per-user lock until the upload's insert commits, so two parallel uploads
    can't both pass the count (FR-11)."""
    await session.execute(_LOCK_USER_UPLOADS_SQL, {"user_id": str(user_id)})
    owned = await session.scalar(
        select(func.count()).select_from(Document).where(Document.user_id == user_id)
    )
    if (owned or 0) >= limit:
        raise AppError(ErrorCode.DOC_LIMIT_REACHED, 403, params={"max_docs": limit})


async def create_document(
    session: AsyncSession,
    storage: PdfStorage,
    settings: Settings,
    user_id: UUID,
    file: UploadFile,
) -> tuple[Document, bytes]:
    """Validates, stores and records an upload (TRD §7.4 steps 2-7, in that order).

    Returns the new `processing` document and the PDF bytes, which go straight to the
    ingestion task so the file is never downloaded again (TRD §6).
    """
    await _check_document_limit(session, user_id, settings.max_docs_per_user)

    # Read one byte past the limit so "exactly the limit" passes and anything more fails.
    data = await file.read(settings.max_upload_mb * 1024 * 1024 + 1)
    check_size(data, settings.max_upload_mb)
    page_count = await asyncio.to_thread(count_pages, data, settings.max_pages)

    document_id = uuid4()
    path = object_path(user_id, document_id)
    await storage.upload(path, data)

    document = Document(
        id=document_id,
        user_id=user_id,
        title=title_from_filename(file.filename),
        original_filename=(file.filename or "")[:MAX_FILENAME_CHARS],
        storage_path=path,
        file_size_bytes=len(data),
        page_count=page_count,
    )
    try:
        session.add(document)
        await session.commit()
    except SQLAlchemyError as exc:
        await session.rollback()
        logger.error("documents: insert failed (%s), removing stored file", type(exc).__name__)
        await _remove_quietly(storage, path)
        raise AppError(ErrorCode.INTERNAL_ERROR, 500) from exc
    await session.refresh(document)
    logger.info("documents: uploaded %s pages, %s bytes", page_count, len(data))
    return document, data


async def _remove_quietly(storage: PdfStorage, path: str) -> None:
    """Best-effort cleanup after a failed insert; the original error is what we report."""
    try:
        await storage.remove(path)
    except AppError:
        logger.error("documents: orphaned storage object left behind after failed insert")


async def rename_document(
    session: AsyncSession, user_id: UUID, document_id: UUID, title: str
) -> Document:
    document = await get_owned_document(session, user_id, document_id)
    document.title = title
    await session.commit()
    await session.refresh(document)  # updated_at is set by a DB trigger
    return document


async def delete_document(
    session: AsyncSession, storage: PdfStorage, user_id: UUID, document_id: UUID
) -> None:
    """Storage first (FR-19): if it fails, the DB is untouched and the user can retry."""
    document = await get_owned_document(session, user_id, document_id)
    await storage.remove(document.storage_path)
    # Chunks and messages go with it through ON DELETE CASCADE (TRD §5.2).
    await session.execute(
        delete(Document).where(Document.id == document_id, Document.user_id == user_id)
    )
    await session.commit()


async def signed_file_url(
    session: AsyncSession,
    storage: PdfStorage,
    settings: Settings,
    user_id: UUID,
    document_id: UUID,
) -> str:
    document = await get_owned_document(session, user_id, document_id)
    if document.status == "failed":
        raise AppError(ErrorCode.DOCUMENT_NOT_READY, 409)
    return await storage.signed_url(document.storage_path, settings.signed_url_ttl_sec)
