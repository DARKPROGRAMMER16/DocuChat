"""Direct SQL helpers for arranging and checking DB state in tests.

They use their own short-lived engine and event loop, so sync tests can call them freely.
"""

import asyncio
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

from app.config import Settings


def run_sql(settings: Settings, sql: str, params: dict[str, Any] | None = None) -> list[Any]:
    async def _run() -> list[Any]:
        engine = create_async_engine(settings.database_url.get_secret_value())
        try:
            async with engine.begin() as conn:
                result = await conn.execute(text(sql), params or {})
                return list(result.all()) if result.returns_rows else []
        finally:
            await engine.dispose()

    return asyncio.run(_run())


def ensure_auth_user(settings: Settings, user_id: UUID) -> None:
    """documents.user_id references auth.users, so test users must exist there."""
    run_sql(
        settings,
        """
        insert into auth.users (id, email, aud, role)
        values (:id, :email, 'authenticated', 'authenticated')
        on conflict (id) do nothing
        """,
        {"id": user_id, "email": f"test-{user_id}@example.com"},
    )


def reset_user_data(settings: Settings, user_id: UUID) -> None:
    """Documents (chunks and messages cascade) and today's question count."""
    run_sql(settings, "delete from public.documents where user_id = :id", {"id": user_id})
    run_sql(settings, "delete from public.usage_daily where user_id = :id", {"id": user_id})
