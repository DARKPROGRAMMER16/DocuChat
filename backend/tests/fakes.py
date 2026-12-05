"""Test doubles for external services."""

import hashlib
import math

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
