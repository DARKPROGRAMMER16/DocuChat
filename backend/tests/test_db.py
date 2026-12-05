"""DB errors must not carry user content into logs (TRD §12)."""

import asyncio
from uuid import UUID

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.config import Settings
from app.db import create_engine

SECRET_TEXT = "confidential clause from a private pdf"


def test_db_error_messages_hide_bound_parameters(settings: Settings) -> None:
    async def insert_orphan_chunk() -> None:
        engine = create_engine(settings)
        try:
            async with engine.begin() as conn:
                await conn.execute(
                    text(
                        "insert into chunks (document_id, user_id, chunk_index, page_number,"
                        " content, embedding) values (:d, :u, 0, 1, :content,"
                        " array_fill(0.1::real, array[384])::extensions.vector)"
                    ),
                    {"d": UUID(int=7), "u": UUID(int=7), "content": SECRET_TEXT},
                )
        finally:
            await engine.dispose()

    with pytest.raises(IntegrityError) as excinfo:
        asyncio.run(insert_orphan_chunk())

    assert SECRET_TEXT not in str(excinfo.value)
