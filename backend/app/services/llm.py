"""Chat model factory, streaming with provider fallback, question rewrite (TRD §8.6, FR-44).

Model names live in settings only: providers rename and retire models often (PRD §8).
"""

import asyncio
import logging
from collections.abc import AsyncIterator, Callable, Sequence
from dataclasses import dataclass
from typing import Any

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import BaseMessage, BaseMessageChunk
from langchain_groq import ChatGroq
from langchain_ollama import ChatOllama
from langchain_openai import ChatOpenAI

from app.config import LlmProvider, Settings

logger = logging.getLogger(__name__)

OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
APP_TITLE = "DocuChat"
ANSWER_TEMPERATURE = 0.1
ANSWER_MAX_TOKENS = 1024
REWRITE_TEMPERATURE = 0.0
REWRITE_MAX_TOKENS = 128
REWRITE_TIMEOUT_S = 10.0
PROVIDER_REQUEST_TIMEOUT_S = 60.0
OLLAMA_CONTEXT_TOKENS = 8192  # Ollama's default context is too small for TOP_K passages + history

ModelFactory = Callable[[LlmProvider, bool], BaseChatModel]


class LlmUnavailableError(Exception):
    """Every provider failed before producing a first token."""


@dataclass(frozen=True)
class TextChunk:
    text: str
    model: str


def make_chat_model(settings: Settings, provider: LlmProvider, fast: bool) -> BaseChatModel:
    """`fast` = the small model for the rewrite step."""
    temperature = REWRITE_TEMPERATURE if fast else ANSWER_TEMPERATURE
    max_tokens = REWRITE_MAX_TOKENS if fast else ANSWER_MAX_TOKENS
    if provider == "ollama":
        return ChatOllama(
            base_url=settings.ollama_base_url,
            model=settings.ollama_fast_model if fast else settings.ollama_model,
            temperature=temperature,
            num_ctx=OLLAMA_CONTEXT_TOKENS,
            num_predict=max_tokens,
        )
    if provider == "groq":
        return ChatGroq(
            api_key=settings.groq_api_key,
            model=settings.groq_fast_model if fast else settings.groq_model,
            temperature=temperature,
            max_tokens=max_tokens,
            reasoning_effort="low",  # gpt-oss: least thinking before the first visible token
            timeout=PROVIDER_REQUEST_TIMEOUT_S,
            max_retries=0,
        )
    return ChatOpenAI(
        base_url=OPENROUTER_BASE_URL,
        api_key=settings.openrouter_api_key,
        model=settings.openrouter_fast_model if fast else settings.openrouter_model,
        temperature=temperature,
        max_completion_tokens=max_tokens,  # langchain-openai's name for max_tokens
        timeout=PROVIDER_REQUEST_TIMEOUT_S,
        max_retries=0,
        default_headers={"HTTP-Referer": settings.site_url, "X-Title": APP_TITLE},
    )


def visible_text(chunk: BaseMessageChunk) -> str:
    """Only the answer text. Reasoning from gpt-oss arrives in additional_kwargs or as
    reasoning blocks and must never reach the user (TRD §8.5 step 9)."""
    if isinstance(chunk.content, str):
        return chunk.content
    return "".join(
        block.get("text", "")
        for block in chunk.content
        if isinstance(block, dict) and block.get("type") == "text"
    )


def _model_name(model: BaseChatModel) -> str:
    return str(getattr(model, "model", None) or getattr(model, "model_name", None) or "unknown")


class LlmClient:
    def __init__(self, settings: Settings, factory: ModelFactory | None = None) -> None:
        self._settings = settings
        self._factory: ModelFactory = factory or self._cached_model
        # Building a model creates HTTP clients synchronously; do it once per kind.
        self._models: dict[tuple[LlmProvider, bool], BaseChatModel] = {}

    def _cached_model(self, provider: LlmProvider, fast: bool) -> BaseChatModel:
        key = (provider, fast)
        if key not in self._models:
            self._models[key] = make_chat_model(self._settings, provider, fast)
        return self._models[key]

    def _providers(self) -> list[LlmProvider]:
        providers: list[LlmProvider] = [self._settings.llm_provider]
        fallback = self._settings.llm_fallback_provider
        if fallback != "none" and fallback not in providers:
            providers.append(fallback)
        return providers

    async def stream_answer(
        self, messages: Sequence[BaseMessage], metadata: dict[str, Any] | None = None
    ) -> AsyncIterator[TextChunk]:
        """Yields answer text. Falls back to the next provider only if one fails before its
        first token (FR-44); an error after that is raised, since half an answer from one
        model followed by another model's answer would read as nonsense."""
        for provider in self._providers():
            model = self._factory(provider, False)
            name = _model_name(model)
            # run_name and metadata show up in LangSmith traces (TRD §13.1).
            stream = model.astream(
                list(messages), config={"run_name": "answer", "metadata": metadata or {}}
            )
            try:
                first = await asyncio.wait_for(
                    anext(stream), timeout=self._settings.first_token_timeout_s
                )
            # Any provider failure (HTTP error, auth, timeout, empty stream) means: try the
            # next provider. The SDKs raise many unrelated exception types, hence Exception.
            except Exception as exc:
                logger.warning(
                    "llm: %s failed before first token (%s)", provider, type(exc).__name__
                )
                await _close(stream)
                continue
            yield TextChunk(visible_text(first), name)
            async for chunk in stream:
                yield TextChunk(visible_text(chunk), name)
            return
        raise LlmUnavailableError

    async def rewrite(self, messages: Sequence[BaseMessage]) -> str | None:
        """The rewritten question, or None if every provider failed (caller keeps the
        original question)."""
        for provider in self._providers():
            model = self._factory(provider, True)
            try:
                result = await asyncio.wait_for(
                    model.ainvoke(list(messages), config={"run_name": "rewrite"}),
                    REWRITE_TIMEOUT_S,
                )
            except Exception as exc:
                logger.warning("llm: rewrite on %s failed (%s)", provider, type(exc).__name__)
                continue
            return visible_text(result)  # type: ignore[arg-type]
        return None


async def _close(stream: AsyncIterator[BaseMessageChunk]) -> None:
    aclose = getattr(stream, "aclose", None)
    if aclose is not None:
        try:
            await aclose()
        except Exception as exc:
            logger.debug("llm: closing failed stream raised %s", type(exc).__name__)
