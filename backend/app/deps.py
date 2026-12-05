"""Shared FastAPI dependencies (TRD §4)."""

import asyncio
import math
import time
from typing import Annotated
from uuid import UUID

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from limits import parse
from limits.storage import MemoryStorage
from limits.strategies import MovingWindowRateLimiter
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import AuthUser, TokenVerifier, unauthenticated
from app.config import Settings
from app.db import get_db
from app.errors import AppError, ErrorCode
from app.services.chat_service import ChatService
from app.services.ingestion import Ingestor
from app.services.storage import PdfStorage

# auto_error=False so a missing header gets our UNAUTHENTICATED shape, not FastAPI's.
_bearer = HTTPBearer(auto_error=False)


async def get_current_user(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> AuthUser:
    if credentials is None:
        raise unauthenticated()
    verifier: TokenVerifier = request.app.state.token_verifier
    return await asyncio.to_thread(verifier.verify, credentials.credentials)


CurrentUser = Annotated[AuthUser, Depends(get_current_user)]


def get_settings_dep(request: Request) -> Settings:
    settings: Settings = request.app.state.settings
    return settings


def get_storage(request: Request) -> PdfStorage:
    storage: PdfStorage = request.app.state.storage
    return storage


def get_ingestor(request: Request) -> Ingestor:
    ingestor: Ingestor = request.app.state.ingestor
    return ingestor


AppSettings = Annotated[Settings, Depends(get_settings_dep)]
Ingestion = Annotated[Ingestor, Depends(get_ingestor)]
Storage = Annotated[PdfStorage, Depends(get_storage)]
DbSession = Annotated[AsyncSession, Depends(get_db)]


class RateLimiter:
    """Per-user moving-window limits in process memory (TRD §12; one Render instance)."""

    def __init__(self) -> None:
        self._limiter = MovingWindowRateLimiter(MemoryStorage())

    def hit(self, limit: str, scope: str, user_id: UUID) -> None:
        item = parse(limit)
        if self._limiter.hit(item, scope, str(user_id)):
            return
        reset_at = self._limiter.get_window_stats(item, scope, str(user_id)).reset_time
        retry_after = max(1, math.ceil(reset_at - time.time()))
        raise AppError(ErrorCode.RATE_LIMITED, 429, headers={"Retry-After": str(retry_after)})


async def limit_uploads(request: Request, user: CurrentUser, settings: AppSettings) -> None:
    limiter: RateLimiter = request.app.state.rate_limiter
    limiter.hit(settings.upload_rate_limit, "upload", user.id)


UploadRateLimit = Depends(limit_uploads)


async def limit_chat(request: Request, user: CurrentUser, settings: AppSettings) -> None:
    limiter: RateLimiter = request.app.state.rate_limiter
    limiter.hit(settings.chat_rate_limit, "chat", user.id)


ChatRateLimit = Depends(limit_chat)


def get_chat_service(request: Request) -> ChatService:
    chat: ChatService = request.app.state.chat
    return chat


Chat = Annotated[ChatService, Depends(get_chat_service)]
