"""Test doubles for external services."""

import asyncio
import hashlib
import math
from collections.abc import AsyncIterator
from typing import Any

from langchain_core.language_models import BaseChatModel
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage, AIMessageChunk
from langchain_core.outputs import ChatGenerationChunk, ChatResult

from app.errors import AppError, ErrorCode


class FakeStorage:
    """In-memory stand-in for SupabasePdfStorage (TRD §13.2: storage calls are mocked)."""

    def __init__(self) -> None:
        self.objects: dict[str, bytes] = {}
        self.fail_next: str | None = None

    def _maybe_fail(self, action: str) -> None:
        if self.fail_next == action:
            self.fail_next = None
            raise AppError(ErrorCode.STORAGE_ERROR, 502)

    async def upload(self, path: str, data: bytes) -> None:
        self._maybe_fail("upload")
        self.objects[path] = data

    async def remove(self, path: str) -> None:
        self._maybe_fail("remove")
        self.objects.pop(path, None)  # missing counts as removed (FR-19)

    async def signed_url(self, path: str, expires_in: int) -> str:
        self._maybe_fail("signed_url")
        return f"https://storage.test/{path}?expires_in={expires_in}"


class FakeEmbedder:
    """Deterministic 384-dim unit vectors from a text hash; no model download."""

    DIM = 384

    def __init__(self) -> None:
        self.fail = False
        self.calls = 0

    def _vector(self, text: str) -> list[float]:
        seed = int.from_bytes(hashlib.sha256(text.encode()).digest()[:4], "big")
        values = [((seed * (i + 1)) % 997) / 997 + 0.001 for i in range(self.DIM)]
        norm = math.sqrt(sum(v * v for v in values))
        return [v / norm for v in values]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        self.calls += 1
        if self.fail:
            raise RuntimeError("embedding backend exploded")
        return [self._vector(text) for text in texts]

    def embed_query(self, text: str) -> list[float]:
        return self._vector(text)


class FailingChatModel(GenericFakeChatModel):
    """A provider that is down: fails on every call, before any token."""

    def _generate(self, *args: Any, **kwargs: Any) -> ChatResult:
        raise ConnectionError("provider down")

    async def _astream(self, *args: Any, **kwargs: Any) -> AsyncIterator[ChatGenerationChunk]:
        raise ConnectionError("provider down")
        yield  # makes this an async generator


class SlowChatModel(GenericFakeChatModel):
    """Streams one word every `delay` seconds, for stop/disconnect tests."""

    delay: float = 0.05

    async def _astream(self, *args: Any, **kwargs: Any) -> AsyncIterator[ChatGenerationChunk]:
        for word in ["word "] * 200:
            await asyncio.sleep(self.delay)
            yield ChatGenerationChunk(message=AIMessageChunk(content=word))


class FakeLlm:
    """LLM factory for LlmClient (TRD §13.2: fake LLM injected through the factory).

    `answers[provider]` is what that provider streams; providers in `down` fail.
    """

    def __init__(self) -> None:
        self.answers: dict[str, str] = {
            "ollama": "The refund window is 30 days [p. 1].",
            "groq": "Groq says 30 days [p. 1].",
            "openrouter": "OpenRouter says 30 days [p. 1].",
        }
        self.rewrite_text = "What is the refund window for digital goods?"
        self.down: set[str] = set()
        self.slow = False
        self.calls: list[tuple[str, bool]] = []

    def __call__(self, provider: str, fast: bool) -> BaseChatModel:
        self.calls.append((provider, fast))
        if provider in self.down:
            return FailingChatModel(messages=iter([]))
        if self.slow and not fast:
            return SlowChatModel(messages=iter([]))
        text = self.rewrite_text if fast else self.answers[provider]
        return GenericFakeChatModel(messages=iter([AIMessage(content=text)]))

    @property
    def answer_calls(self) -> list[str]:
        return [provider for provider, fast in self.calls if not fast]

    @property
    def rewrite_calls(self) -> list[str]:
        return [provider for provider, fast in self.calls if fast]
