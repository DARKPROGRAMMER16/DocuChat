"""Liveness check used by Render, uptime pings and the frontend wake-up banner (TRD §7.3)."""

import logging
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app import __version__
from app.db import get_db, ping
from app.errors import AppError, ErrorCode
from app.schemas import HealthOut

logger = logging.getLogger(__name__)

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthOut, response_model_exclude_none=True)
async def health(
    session: Annotated[AsyncSession, Depends(get_db)], deep: bool = False
) -> HealthOut:
    # The session connects lazily, so the plain check never touches the DB and a
    # waking server answers fast.
    if not deep:
        return HealthOut(status="ok", version=__version__)
    try:
        await ping(session)
    except (SQLAlchemyError, OSError) as exc:
        logger.error("deep health: database unreachable (%s)", type(exc).__name__)
        raise AppError(ErrorCode.INTERNAL_ERROR, 500, details={"db": "error"}) from exc
    return HealthOut(status="ok", db="ok")
