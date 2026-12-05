"""Per-user daily question counter and the usage summary (TRD §5.3, FRD FR-33, FR-50)."""

from datetime import UTC, datetime, time, timedelta
from uuid import UUID

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings
from app.errors import AppError, ErrorCode
from app.models import Document
from app.schemas import UsageOut

# Atomic increment that refuses past the limit: no row back means the limit is reached.
_INCREMENT_SQL = text(
    """
    insert into public.usage_daily (user_id, day, message_count)
    values (:user_id, (now() at time zone 'utc')::date, 1)
    on conflict (user_id, day) do update
      set message_count = public.usage_daily.message_count + 1
      where public.usage_daily.message_count < :limit
    returning message_count
    """
)

_TODAY_SQL = text(
    """
    select message_count from public.usage_daily
    where user_id = :user_id and day = (now() at time zone 'utc')::date
    """
)


async def count_question(session: AsyncSession, user_id: UUID, limit: int) -> int:
    """Counts one question for today (UTC). Caller commits with the saved message."""
    count = (await session.execute(_INCREMENT_SQL, {"user_id": user_id, "limit": limit})).scalar()
    if count is None:
        raise AppError(ErrorCode.DAILY_LIMIT_REACHED, 429, params={"limit": limit})
    return int(count)


async def questions_today(session: AsyncSession, user_id: UUID) -> int:
    count = (await session.execute(_TODAY_SQL, {"user_id": user_id})).scalar()
    return int(count or 0)


def next_utc_midnight(now: datetime) -> datetime:
    tomorrow = now.astimezone(UTC).date() + timedelta(days=1)
    return datetime.combine(tomorrow, time.min, tzinfo=UTC)


async def get_usage(session: AsyncSession, user_id: UUID, settings: Settings) -> UsageOut:
    documents_used = await session.scalar(
        select(func.count()).select_from(Document).where(Document.user_id == user_id)
    )
    return UsageOut(
        documents_used=documents_used or 0,
        documents_limit=settings.max_docs_per_user,
        messages_today=await questions_today(session, user_id),
        messages_limit=settings.daily_message_limit,
        resets_at=next_utc_midnight(datetime.now(UTC)),
    )
