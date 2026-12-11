"""Settings parsing (TRD §10.1)."""

import pytest
from pydantic import ValidationError

from app.config import Settings


@pytest.mark.parametrize(("raw", "expected"), [("", None), ("1", 1), ("4", 4)])
def test_embedding_threads_reads_empty_as_one_per_cpu(
    monkeypatch: pytest.MonkeyPatch, raw: str, expected: int | None
) -> None:
    # .env.example ships `EMBEDDING_THREADS=` empty; that must not stop the app from starting.
    monkeypatch.setenv("EMBEDDING_THREADS", raw)

    assert Settings().embedding_threads == expected  # type: ignore[call-arg]  # rest from .env


@pytest.mark.parametrize("raw", ["0", "-1"])
def test_embedding_threads_rejects_values_below_one(
    monkeypatch: pytest.MonkeyPatch, raw: str
) -> None:
    # onnxruntime reads 0 as "all cores", the setting this option exists to avoid.
    monkeypatch.setenv("EMBEDDING_THREADS", raw)

    with pytest.raises(ValidationError):
        Settings()  # type: ignore[call-arg]  # rest from .env
