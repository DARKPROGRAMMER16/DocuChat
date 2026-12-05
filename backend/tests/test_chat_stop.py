"""Client stop / disconnect saves the partial answer as "stopped" (TRD §7.6, FR-41)."""

import asyncio
from uuid import UUID

import pytest

from app.config import Settings
from app.db import create_engine, create_sessionmaker
from app.schemas import MessageIn
from app.services.chat_service import ChatService, prepare_turn
from app.services.llm import LlmClient
from tests.db import run_sql
from tests.fakes import FakeEmbedder, FakeLlm
from tests.tokens import USER_A

pytestmark = pytest.mark.usefixtures("users")


def ready_document_with_chunk(settings: Settings) -> UUID:
    doc_id = UUID(int=43)
    run_sql(
        settings,
        "insert into documents (id, user_id, title, original_filename, storage_path,"
        " file_size_bytes, status) values (:id, :u, 'T', 't.pdf', 'p', 1, 'ready')",
        {"id": doc_id, "u": USER_A},
    )
    run_sql(
        settings,
        "insert into chunks (document_id, user_id, chunk_index, page_number, content, embedding)"
        " values (:id, :u, 0, 1, 'Refunds: 30 days.',"
        " array_fill(0.1::real, array[384])::extensions.vector)",
        {"id": doc_id, "u": USER_A},
    )
    return doc_id


def test_disconnect_mid_answer_saves_partial_answer_as_stopped(settings: Settings) -> None:
    doc_id = ready_document_with_chunk(settings)
    llm = FakeLlm()
    llm.slow = True

    async def ask_then_disconnect() -> UUID:
        engine = create_engine(settings)
        try:
            sessionmaker = create_sessionmaker(engine)
            chat = ChatService(sessionmaker, FakeEmbedder(), LlmClient(settings, llm), settings)  # type: ignore[arg-type]
            async with sessionmaker() as session:
                turn = await prepare_turn(
                    session, settings, USER_A, doc_id, MessageIn(content="Refunds?")
                )
            stream = chat.stream(turn)
            received = 0
            async for item in stream:
                received += item.startswith("event: token")
                if received == 5:
                    break
            await stream.aclose()  # what Starlette does when the client goes away
            await asyncio.sleep(0.3)  # let the cancelled producer save
            return turn.assistant_message_id
        finally:
            await engine.dispose()

    assistant_id = asyncio.run(ask_then_disconnect())

    [(status, content)] = run_sql(
        settings, "select status, content from messages where id = :id", {"id": assistant_id}
    )
    assert status == "stopped"
    assert content.startswith("word word word word")


def test_disconnect_after_the_answer_is_saved_keeps_it_complete(settings: Settings) -> None:
    doc_id = ready_document_with_chunk(settings)

    async def read_until_citations_then_disconnect() -> UUID:
        engine = create_engine(settings)
        try:
            sessionmaker = create_sessionmaker(engine)
            chat = ChatService(
                sessionmaker, FakeEmbedder(), LlmClient(settings, FakeLlm()), settings
            )  # type: ignore[arg-type]
            async with sessionmaker() as session:
                turn = await prepare_turn(
                    session, settings, USER_A, doc_id, MessageIn(content="Refunds?")
                )
            stream = chat.stream(turn)
            async for item in stream:
                if item.startswith("event: citations"):
                    break
            await stream.aclose()
            await asyncio.sleep(0.3)
            return turn.assistant_message_id
        finally:
            await engine.dispose()

    assistant_id = asyncio.run(read_until_citations_then_disconnect())

    [(status,)] = run_sql(
        settings, "select status from messages where id = :id", {"id": assistant_id}
    )
    assert status == "complete"


def test_prepare_turn_releases_its_connection_before_streaming(settings: Settings) -> None:
    doc_id = ready_document_with_chunk(settings)

    async def prepare() -> bool:
        engine = create_engine(settings)
        try:
            async with create_sessionmaker(engine)() as session:
                await prepare_turn(session, settings, USER_A, doc_id, MessageIn(content="Q?"))
                return session.in_transaction()
        finally:
            await engine.dispose()

    assert asyncio.run(prepare()) is False
