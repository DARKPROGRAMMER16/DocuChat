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


class _RecordingTextEmbedding:
    """Stands in for fastembed.TextEmbedding: records its options, returns fixed vectors."""

    options: dict[str, object] = {}

    def __init__(self, **options: object) -> None:
        type(self).options = options

    def embed(self, texts: list[str]) -> list[list[float]]:
        return [[1.0] + [0.0] * 383 for _ in texts]


@pytest.mark.parametrize(("threads", "expected"), [(1, 1), (None, None)])
def test_fastembed_uses_the_configured_thread_count(
    settings: Settings,
    monkeypatch: pytest.MonkeyPatch,
    threads: int | None,
    expected: int | None,
) -> None:
    # Render's free instance has 0.1 CPU but reports the host's cores: one thread per core made
    # embedding ~4x slower than a single thread (measured 2026-12-06, TRD §16.2).
    monkeypatch.setattr("app.services.embeddings.TextEmbedding", _RecordingTextEmbedding)

    create_embedder(settings.model_copy(update={"embedding_threads": threads}))

    assert _RecordingTextEmbedding.options["threads"] == expected
