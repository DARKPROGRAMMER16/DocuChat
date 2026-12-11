"""Text embeddings with BAAI/bge-small-en-v1.5 (TRD §8.3, D6).

Never change the model without re-processing every document: stored vectors would stop
matching new queries.
"""

import logging
from typing import Protocol

import numpy as np
from fastembed import TextEmbedding
from huggingface_hub import InferenceClient

from app.config import Settings

logger = logging.getLogger(__name__)

# BGE retrieval instruction, added to queries only (TRD §8.1). Added explicitly rather than
# through library defaults so FastEmbed and the HF API behave the same.
QUERY_PREFIX = "Represent this sentence for searching relevant passages: "
WARM_UP_TEXT = "warm up"


class Embedder(Protocol):
    """Blocking (CPU or network): call through asyncio.to_thread."""

    def embed_documents(self, texts: list[str]) -> list[list[float]]: ...
    def embed_query(self, text: str) -> list[float]: ...


def to_pgvector(vector: list[float]) -> str:
    """pgvector's text form, bound as a parameter and cast with `cast(:v as vector)`."""
    return "[" + ",".join(f"{value:.7f}" for value in vector) + "]"


def _normalised(vectors: np.ndarray) -> list[list[float]]:
    matrix = np.atleast_2d(np.asarray(vectors, dtype=np.float32))
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    rows: list[list[float]] = (matrix / norms).tolist()
    return rows


class FastEmbedEmbedder:
    def __init__(self, model_name: str, cache_dir: str, threads: int | None = None) -> None:
        self._model = TextEmbedding(model_name=model_name, cache_dir=cache_dir, threads=threads)

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return _normalised(np.array(list(self._model.embed(texts))))

    def embed_query(self, text: str) -> list[float]:
        return self.embed_documents([QUERY_PREFIX + text])[0]


class HfApiEmbedder:
    """Hosted fallback if the server is too small for the ONNX model (PRD §8)."""

    def __init__(self, model_name: str, token: str) -> None:
        self._client = InferenceClient(token=token)
        self._model_name = model_name

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return _normalised(self._client.feature_extraction(texts, model=self._model_name))

    def embed_query(self, text: str) -> list[float]:
        return self.embed_documents([QUERY_PREFIX + text])[0]


def create_embedder(settings: Settings) -> Embedder:
    """Loads the model and runs one embedding so the first upload isn't slow. Blocking."""
    embedder: Embedder
    if settings.embeddings_provider == "hf_api":
        embedder = HfApiEmbedder(settings.embedding_model, settings.hf_token.get_secret_value())
    else:
        embedder = FastEmbedEmbedder(
            settings.embedding_model, settings.fastembed_cache_dir, settings.embedding_threads
        )
    dim = len(embedder.embed_query(WARM_UP_TEXT))
    if dim != settings.embedding_dim:
        raise RuntimeError(f"embedding dim {dim} != EMBEDDING_DIM {settings.embedding_dim}")
    logger.info(
        "embeddings: %s ready (%s, dim %s)", settings.embedding_model, type(embedder).__name__, dim
    )
    return embedder
