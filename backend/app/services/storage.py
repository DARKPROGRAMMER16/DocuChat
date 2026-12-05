"""Private PDF storage in Supabase Storage (TRD §6). Failures become STORAGE_ERROR (502)."""

import logging
from typing import Protocol
from uuid import UUID

import httpx
from pydantic import ValidationError
from storage3 import AsyncStorageClient
from storage3.exceptions import StorageApiError

from app.config import Settings
from app.errors import AppError, ErrorCode

logger = logging.getLogger(__name__)

PDF_CONTENT_TYPE = "application/pdf"
STORAGE_TIMEOUT_SECONDS = 30.0


def object_path(user_id: UUID, document_id: UUID) -> str:
    # The first folder must be the user id: the storage RLS policy checks it (TRD §5.2).
    return f"{user_id}/{document_id}.pdf"


class PdfStorage(Protocol):
    """What the document service needs; tests swap in an in-memory fake."""

    async def upload(self, path: str, data: bytes) -> None: ...
    async def remove(self, path: str) -> None: ...
    async def signed_url(self, path: str, expires_in: int) -> str: ...


def _storage_error(action: str, exc: Exception) -> AppError:
    logger.error("storage: %s failed (%s)", action, type(exc).__name__)
    return AppError(ErrorCode.STORAGE_ERROR, 502)


class SupabasePdfStorage:
    def __init__(self, client: AsyncStorageClient, http: httpx.AsyncClient, bucket: str) -> None:
        self._client = client
        self._http = http
        self._bucket = bucket

    @classmethod
    def from_settings(cls, settings: Settings) -> "SupabasePdfStorage":
        # The secret key bypasses storage RLS, so ownership is checked in the service first.
        key = settings.supabase_secret_key.get_secret_value()
        http = httpx.AsyncClient(timeout=STORAGE_TIMEOUT_SECONDS)
        client = AsyncStorageClient(
            url=f"{settings.supabase_url}/storage/v1/",
            headers={"apikey": key, "Authorization": f"Bearer {key}"},
            http_client=http,
        )
        return cls(client, http, settings.storage_bucket)

    async def close(self) -> None:
        await self._http.aclose()

    async def upload(self, path: str, data: bytes) -> None:
        try:
            await self._client.from_(self._bucket).upload(
                path, data, {"content-type": PDF_CONTENT_TYPE, "upsert": "false"}
            )
        except (StorageApiError, httpx.HTTPError) as exc:
            raise _storage_error("upload", exc) from exc

    async def remove(self, path: str) -> None:
        """A missing object counts as removed (FR-19): Storage returns an empty list for it."""
        try:
            await self._client.from_(self._bucket).remove([path])
        except (StorageApiError, httpx.HTTPError) as exc:
            raise _storage_error("remove", exc) from exc

    async def signed_url(self, path: str, expires_in: int) -> str:
        try:
            response = await self._client.from_(self._bucket).create_signed_url(path, expires_in)
        except (StorageApiError, httpx.HTTPError, ValidationError) as exc:
            # ValidationError: storage3 couldn't parse the response body.
            raise _storage_error("signed_url", exc) from exc
        url = response.get("signedURL") or response.get("signedUrl")
        if not url:
            raise _storage_error("signed_url", ValueError("no signed URL in response"))
        return url
