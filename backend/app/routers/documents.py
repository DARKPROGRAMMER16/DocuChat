"""Document routes (TRD §7.4). HTTP only; logic lives in app/services/documents.py."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, File, Query, Response, UploadFile, status

from app.deps import AppSettings, CurrentUser, DbSession, Ingestion, Storage, UploadRateLimit
from app.schemas import DocumentListOut, DocumentOut, DocumentUpdateIn, SignedUrlOut
from app.services import documents

router = APIRouter(prefix="/api/v1/documents", tags=["documents"])


@router.get("", response_model=DocumentListOut)
async def list_documents(
    user: CurrentUser,
    session: DbSession,
    settings: AppSettings,
    q: Annotated[str | None, Query(max_length=120)] = None,
) -> DocumentListOut:
    items = await documents.list_documents(session, user.id, q, settings)
    return DocumentListOut(items=[DocumentOut.model_validate(d) for d in items])


@router.post(
    "",
    response_model=DocumentOut,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[UploadRateLimit],
)
async def upload_document(
    user: CurrentUser,
    session: DbSession,
    storage: Storage,
    settings: AppSettings,
    ingestor: Ingestion,
    background_tasks: BackgroundTasks,
    file: Annotated[UploadFile, File()],
) -> DocumentOut:
    document, data = await documents.create_document(session, storage, settings, user.id, file)
    background_tasks.add_task(ingestor.ingest, document.id, user.id, data)
    return DocumentOut.model_validate(document)


@router.get("/{document_id}", response_model=DocumentOut)
async def get_document(user: CurrentUser, session: DbSession, document_id: UUID) -> DocumentOut:
    document = await documents.get_owned_document(session, user.id, document_id)
    return DocumentOut.model_validate(document)


@router.patch("/{document_id}", response_model=DocumentOut)
async def rename_document(
    user: CurrentUser, session: DbSession, document_id: UUID, body: DocumentUpdateIn
) -> DocumentOut:
    document = await documents.rename_document(session, user.id, document_id, body.title)
    return DocumentOut.model_validate(document)


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    user: CurrentUser, session: DbSession, storage: Storage, document_id: UUID
) -> Response:
    await documents.delete_document(session, storage, user.id, document_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{document_id}/file", response_model=SignedUrlOut)
async def get_document_file(
    user: CurrentUser,
    session: DbSession,
    storage: Storage,
    settings: AppSettings,
    document_id: UUID,
) -> SignedUrlOut:
    url = await documents.signed_file_url(session, storage, settings, user.id, document_id)
    return SignedUrlOut(url=url, expires_in=settings.signed_url_ttl_sec)
