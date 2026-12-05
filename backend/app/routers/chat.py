"""Chat routes (TRD §7.5, §7.6). HTTP only; logic lives in app/services/chat_service.py."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Response, status
from fastapi.responses import StreamingResponse

from app.deps import AppSettings, Chat, ChatRateLimit, CurrentUser, DbSession
from app.schemas import MessageIn, MessageListOut, MessageOut
from app.services import chat_service

router = APIRouter(prefix="/api/v1/documents/{document_id}/messages", tags=["chat"])

HISTORY_PAGE_SIZE = 50
HISTORY_MAX_PAGE_SIZE = 100
SSE_HEADERS = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}


@router.get("", response_model=MessageListOut)
async def list_messages(
    user: CurrentUser,
    session: DbSession,
    document_id: UUID,
    limit: Annotated[int, Query(ge=1, le=HISTORY_MAX_PAGE_SIZE)] = HISTORY_PAGE_SIZE,
    before: UUID | None = None,
) -> MessageListOut:
    items, has_more = await chat_service.list_messages(session, user.id, document_id, limit, before)
    return MessageListOut(items=[MessageOut.model_validate(m) for m in items], has_more=has_more)


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
async def clear_messages(user: CurrentUser, session: DbSession, document_id: UUID) -> Response:
    await chat_service.clear_messages(session, user.id, document_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("", dependencies=[ChatRateLimit], response_class=StreamingResponse)
async def ask(
    user: CurrentUser,
    session: DbSession,
    settings: AppSettings,
    chat: Chat,
    document_id: UUID,
    body: MessageIn,
) -> StreamingResponse:
    """Checks run first and fail as JSON; after that the answer streams as SSE."""
    turn = await chat_service.prepare_turn(session, settings, user.id, document_id, body)
    return StreamingResponse(chat.stream(turn), media_type="text/event-stream", headers=SSE_HEADERS)
