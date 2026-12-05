"""Test doubles for external services."""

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
