"""Real FastEmbed model (downloads ~130 MB on first run; cached in FASTEMBED_CACHE_DIR)."""

import math

import pytest

from app.config import Settings
from app.services.embeddings import FastEmbedEmbedder, create_embedder


@pytest.fixture(scope="module")
def real_embedder() -> FastEmbedEmbedder:
    from app.config import get_settings

    settings = get_settings()
    return FastEmbedEmbedder(settings.embedding_model, settings.fastembed_cache_dir)


def cosine(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b, strict=True))


def test_vectors_are_384_dims_and_normalised(real_embedder: FastEmbedEmbedder) -> None:
    [vector] = real_embedder.embed_documents(["Either party may terminate with 30 days notice."])

    assert len(vector) == 384
    assert math.isclose(sum(v * v for v in vector), 1.0, rel_tol=1e-4)


def test_query_is_closest_to_the_relevant_passage(real_embedder: FastEmbedEmbedder) -> None:
    relevant, unrelated = real_embedder.embed_documents(
        [
            "Either party may terminate this agreement with 30 days written notice.",
            "The office cafeteria serves lunch from noon to 2 pm.",
        ]
    )

    query = real_embedder.embed_query("How much notice do I need to give to end the contract?")

    assert cosine(query, relevant) > cosine(query, unrelated) + 0.1


def test_create_embedder_checks_the_dimension(settings: Settings) -> None:
    with pytest.raises(RuntimeError, match="EMBEDDING_DIM"):
        create_embedder(settings.model_copy(update={"embedding_dim": 768}))
