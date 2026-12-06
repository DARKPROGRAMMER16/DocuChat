"""Chat: history, clear, and one question → streamed answer (TRD §7.5, §7.6, §8.5).

Never logs questions or answers (TRD §12): only ids, lengths, timings and scores.
"""

import asyncio
import json
import logging
import time
from collections.abc import AsyncGenerator, Sequence
from dataclasses import dataclass, field
from datetime import timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import ColumnElement, and_, delete, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.config import Settings
from app.errors import MESSAGES, AppError, ErrorCode
from app.models import Message
from app.schemas import MessageIn
from app.services import usage
from app.services.citations import Hit, SelectedCitation, select_citations
from app.services.documents import get_owned_document
from app.services.embeddings import Embedder
from app.services.llm import LlmClient, LlmUnavailableError
from app.services.prompts import (
    NOT_FOUND_TEXT,
    Passage,
    Turn,
    build_answer_messages,
    build_rewrite_messages,
    clean_rewrite,
)
from app.services.retrieval import retrieve

logger = logging.getLogger(__name__)

PING_INTERVAL_S = 10.0  # keeps proxies from closing a quiet stream (TRD §7.6)
ANSWER_TIMEOUT_S = 90.0  # total answer time (TRD §8.1)
SSE_PING = ": ping\n\n"
HISTORY_STATUSES = ("complete", "stopped")
# An unfinished placeholder younger than this is treated as still streaming (> 90 s answer
# timeout plus rewrite and search time).
IN_FLIGHT_GRACE_S = 150


# --- history and clear (TRD §7.5) -------------------------------------------------------


async def list_messages(
    session: AsyncSession, user_id: UUID, document_id: UUID, limit: int, before: UUID | None
) -> tuple[list[Message], bool]:
    """Newest `limit` messages older than `before`, returned oldest first (FR-42)."""
    await get_owned_document(session, user_id, document_id)
    stmt = select(Message).where(
        Message.document_id == document_id,
        Message.user_id == user_id,
        # A reply still being written isn't history yet; the client shows its own stream. An
        # older unfinished one was abandoned (server restart) and shows as failed, with Retry.
        ~_in_flight_reply(),
    )
    if before is not None:
        cursor = await _owned_message(session, user_id, document_id, before)
        stmt = stmt.where(
            or_(
                Message.created_at < cursor.created_at,
                and_(Message.created_at == cursor.created_at, Message.id < cursor.id),
            )
        )
    stmt = stmt.order_by(Message.created_at.desc(), Message.id.desc()).limit(limit + 1)
    rows = list((await session.scalars(stmt)).all())
    return list(reversed(rows[:limit])), len(rows) > limit


async def clear_messages(session: AsyncSession, user_id: UUID, document_id: UUID) -> None:
    """Deletes the conversation; the document, chunks and daily count stay (FR-43)."""
    await get_owned_document(session, user_id, document_id)
    await session.execute(
        delete(Message).where(Message.document_id == document_id, Message.user_id == user_id)
    )
    await session.commit()


async def _owned_message(
    session: AsyncSession, user_id: UUID, document_id: UUID, message_id: UUID, lock: bool = False
) -> Message:
    stmt = select(Message).where(
        Message.id == message_id,
        Message.document_id == document_id,
        Message.user_id == user_id,
    )
    message = await session.scalar(stmt.with_for_update() if lock else stmt)
    if message is None:
        raise AppError(ErrorCode.NOT_FOUND, 404)
    return message


# --- before the stream: checks that answer with normal JSON errors ----------------------


@dataclass(frozen=True)
class PreparedTurn:
    user_id: UUID
    document_id: UUID
    document_title: str
    question: str
    user_message: Message
    assistant_message_id: UUID


def _validated_question(content: str, max_chars: int) -> str:
    question = content.strip()
    if not question:
        raise AppError(ErrorCode.VALIDATION_ERROR, 422)
    if len(question) > max_chars:
        raise AppError(ErrorCode.QUESTION_TOO_LONG, 422, params={"max_chars": max_chars})
    return question


def _unfinished_reply() -> ColumnElement[bool]:
    """A placeholder whose stream never saved a result (still streaming, or the server died).
    Every finished answer, including a failed one, has latency_ms set."""
    return and_(Message.status == "error", Message.latency_ms.is_(None))


def _in_flight_reply() -> ColumnElement[bool]:
    """An unfinished placeholder young enough that its stream may still be running."""
    return and_(
        _unfinished_reply(),
        Message.created_at > func.now() - timedelta(seconds=IN_FLIGHT_GRACE_S),
    )


async def _retried_user_message(
    session: AsyncSession, user_id: UUID, document_id: UUID, message_id: UUID
) -> Message:
    """Retry is for a question whose answer failed (FR-33, FRD §4.4): not one that was
    answered or stopped, and not while an answer is still streaming. Otherwise a retry
    would be a free extra answer outside the daily limit. The question row is locked so
    two retries can't both pass. Earlier failed replies are removed so history shows one
    answer per question."""
    message = await _owned_message(session, user_id, document_id, message_id, lock=True)
    if message.role != "user":
        raise AppError(ErrorCode.VALIDATION_ERROR, 422, details={"retry_of": "not a question"})
    replies = Message.reply_to == message.id, Message.user_id == user_id
    answered = await session.scalar(
        select(Message.id).where(*replies, Message.status.in_(HISTORY_STATUSES))
    )
    if answered is not None:
        raise AppError(ErrorCode.VALIDATION_ERROR, 422, details={"retry_of": "already answered"})
    streaming = await session.scalar(select(Message.id).where(*replies, _in_flight_reply()))
    if streaming is not None:
        raise AppError(ErrorCode.VALIDATION_ERROR, 422, details={"retry_of": "still answering"})
    await session.execute(
        delete(Message).where(
            Message.reply_to == message.id,
            Message.user_id == user_id,
            Message.status == "error",
        )
    )
    return message


async def prepare_turn(
    session: AsyncSession, settings: Settings, user_id: UUID, document_id: UUID, body: MessageIn
) -> PreparedTurn:
    """TRD §8.5 steps 1-4 (the rate limit runs earlier, as a route dependency)."""
    document = await get_owned_document(session, user_id, document_id)
    if document.status != "ready":
        raise AppError(ErrorCode.DOCUMENT_NOT_READY, 409)

    if body.retry_of is not None:
        user_message = await _retried_user_message(session, user_id, document_id, body.retry_of)
    else:
        question = _validated_question(body.content, settings.max_question_chars)
        await usage.count_question(session, user_id, settings.daily_message_limit)
        user_message = Message(
            document_id=document_id,
            user_id=user_id,
            role="user",
            content=question,
            created_at=func.clock_timestamp(),
        )
        session.add(user_message)
        await session.flush()

    # Saved as "error" until the answer completes, so a crash never leaves a fake answer.
    assistant = Message(
        document_id=document_id,
        user_id=user_id,
        role="assistant",
        content="",
        status="error",
        reply_to=user_message.id,
        # now() is the transaction start, which would give the question and its answer the
        # same timestamp and leave their order to the random ids (FR-42 needs real order).
        created_at=func.clock_timestamp(),
    )
    session.add(assistant)
    await session.flush()
    await session.refresh(user_message)  # created_at comes from the DB
    # Commit last: with expire_on_commit=False nothing reloads afterwards, so the request's
    # connection goes back to the pool before the (long) stream starts.
    await session.commit()
    return PreparedTurn(
        user_id=user_id,
        document_id=document_id,
        document_title=document.title,
        question=user_message.content,
        user_message=user_message,
        assistant_message_id=assistant.id,
    )


# --- the stream -------------------------------------------------------------------------


def sse_event(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@dataclass
class _Answer:
    parts: list[str] = field(default_factory=list)
    model: str | None = None
    llm_started: bool = False
    saved: bool = False  # final result stored; a late disconnect must not overwrite it

    @property
    def text(self) -> str:
        return "".join(self.parts)


class ChatService:
    def __init__(
        self,
        sessionmaker: async_sessionmaker[AsyncSession],
        embedder: Embedder,
        llm: LlmClient,
        settings: Settings,
    ) -> None:
        self._sessionmaker = sessionmaker
        self._embedder = embedder
        self._llm = llm
        self._settings = settings
        # Producers keep running after a disconnect to save the partial answer; holding a
        # reference stops them being garbage-collected mid-save.
        self._producers: set[asyncio.Task[None]] = set()

    async def stream(self, turn: PreparedTurn) -> AsyncGenerator[str, None]:
        """SSE text for one answer. Pings while the producer is quiet (TRD §7.6)."""
        queue: asyncio.Queue[str | None] = asyncio.Queue()
        producer = asyncio.create_task(self._produce(turn, queue))
        self._producers.add(producer)
        producer.add_done_callback(self._producers.discard)
        try:
            while True:
                try:
                    item = await asyncio.wait_for(queue.get(), PING_INTERVAL_S)
                except TimeoutError:
                    yield SSE_PING
                    continue
                if item is None:
                    return
                yield item
        finally:
            # Client went away (stop button, closed tab): the producer saves what it has
            # as "stopped" (FR-41). Not awaited: this generator is being cancelled.
            if not producer.done():
                producer.cancel()

    async def _produce(self, turn: PreparedTurn, queue: asyncio.Queue[str | None]) -> None:
        started = time.perf_counter()
        answer = _Answer()
        hits: list[Hit] = []
        try:
            await queue.put(
                sse_event(
                    "start",
                    {
                        "user_message_id": str(turn.user_message.id),
                        "assistant_message_id": str(turn.assistant_message_id),
                    },
                )
            )
            history = await self._history(turn)
            hits = await self._search(turn, history)
            if not hits:
                # FR-37: nothing relevant, so the model is never called.
                answer.parts.append(NOT_FOUND_TEXT)
                await queue.put(sse_event("token", {"t": NOT_FOUND_TEXT}))
            else:
                await self._stream_llm(turn, hits, history, answer, queue)

            citations = select_citations(answer.text, hits)
            await self._save(turn, answer, "complete", citations, started)
            answer.saved = True
            await queue.put(
                sse_event("citations", {"citations": [_citation_json(c) for c in citations]})
            )
            await queue.put(sse_event("done", await self._done_payload(turn)))
            logger.info(
                "chat: answered, %s hits, top score %.3f, %s chars, %.0f ms",
                len(hits),
                hits[0].score if hits else 0.0,
                len(answer.text),
                (time.perf_counter() - started) * 1000,
            )
        except asyncio.CancelledError:
            if not answer.saved:
                await asyncio.shield(self._save(turn, answer, "stopped", [], started))
                logger.info("chat: stopped by client after %s chars", len(answer.text))
            raise
        except (LlmUnavailableError, TimeoutError) as exc:
            logger.warning("chat: LLM unavailable (%s)", type(exc).__name__)
            await self._fail(turn, answer, ErrorCode.LLM_UNAVAILABLE, started, queue)
        # Stream boundary: anything else must still end the stream with an error event.
        except Exception:
            logger.exception("chat: answer failed")
            code = ErrorCode.LLM_UNAVAILABLE if answer.llm_started else ErrorCode.INTERNAL_ERROR
            await self._fail(turn, answer, code, started, queue)
        finally:
            await queue.put(None)

    async def _history(self, turn: PreparedTurn) -> list[Turn]:
        """Last HISTORY_MESSAGES finished messages before this question (FR-35)."""
        cursor = turn.user_message
        async with self._sessionmaker() as session:
            rows = await session.scalars(
                select(Message)
                .where(
                    Message.document_id == turn.document_id,
                    Message.user_id == turn.user_id,
                    Message.status.in_(HISTORY_STATUSES),
                    Message.content != "",
                    or_(
                        Message.created_at < cursor.created_at,
                        and_(Message.created_at == cursor.created_at, Message.id < cursor.id),
                    ),
                )
                .order_by(Message.created_at.desc(), Message.id.desc())
                .limit(self._settings.history_messages)
            )
            messages = list(rows.all())
        return [Turn(m.role, m.content) for m in reversed(messages)]  # type: ignore[arg-type]

    async def _search(self, turn: PreparedTurn, history: Sequence[Turn]) -> list[Hit]:
        query = turn.question
        if history:
            rewritten = await self._llm.rewrite(build_rewrite_messages(history, turn.question))
            if rewritten is not None:
                query = clean_rewrite(rewritten, turn.question)
        vector = await asyncio.to_thread(self._embedder.embed_query, query)
        async with self._sessionmaker() as session:
            return await retrieve(
                session,
                turn.document_id,
                turn.user_id,
                vector,
                self._settings.top_k,
                self._settings.min_similarity,
            )

    async def _stream_llm(
        self,
        turn: PreparedTurn,
        hits: Sequence[Hit],
        history: Sequence[Turn],
        answer: _Answer,
        queue: asyncio.Queue[str | None],
    ) -> None:
        messages = build_answer_messages(
            turn.document_title,
            [Passage(page=h.page, content=h.content) for h in hits],
            history,
            turn.question,
        )
        metadata = {
            "document_id": str(turn.document_id),
            "top_k": self._settings.top_k,
            "scores": [round(h.score, 3) for h in hits],
        }
        async with asyncio.timeout(ANSWER_TIMEOUT_S):
            async for chunk in self._llm.stream_answer(messages, metadata):
                answer.llm_started = True
                answer.model = chunk.model
                if chunk.text:
                    answer.parts.append(chunk.text)
                    await queue.put(sse_event("token", {"t": chunk.text}))

    async def _save(
        self,
        turn: PreparedTurn,
        answer: _Answer,
        status: str,
        citations: Sequence[SelectedCitation],
        started: float,
    ) -> None:
        async with self._sessionmaker() as session:
            await session.execute(
                update(Message)
                .where(Message.id == turn.assistant_message_id, Message.user_id == turn.user_id)
                .values(
                    content=answer.text,
                    status=status,
                    citations=[_citation_json(c) for c in citations],
                    model=answer.model,
                    latency_ms=int((time.perf_counter() - started) * 1000),
                )
            )
            await session.commit()

    async def _fail(
        self,
        turn: PreparedTurn,
        answer: _Answer,
        code: ErrorCode,
        started: float,
        queue: asyncio.Queue[str | None],
    ) -> None:
        """Keeps partial text with status "error" (FR-41) and tells the client."""
        try:
            await self._save(turn, answer, "error", [], started)
        except Exception:
            logger.exception("chat: could not save failed answer")
        await queue.put(sse_event("error", {"code": code.value, "message": MESSAGES[code]}))

    async def _done_payload(self, turn: PreparedTurn) -> dict[str, Any]:
        async with self._sessionmaker() as session:
            today = await usage.questions_today(session, turn.user_id)
        return {
            "message_id": str(turn.assistant_message_id),
            "status": "complete",
            "usage": {
                "messages_today": today,
                "messages_limit": self._settings.daily_message_limit,
            },
        }


def _citation_json(citation: SelectedCitation) -> dict[str, Any]:
    return {
        "page": citation.page,
        "snippet": citation.snippet,
        "score": citation.score,
        "chunk_id": citation.chunk_id,
    }
