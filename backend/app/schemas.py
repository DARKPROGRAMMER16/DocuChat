"""Pydantic request/response models (TRD §7). Mirrored in frontend/src/types/api.ts."""

from datetime import datetime
from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, StringConstraints


class ErrorBody(BaseModel):
    code: str
    message: str
    details: dict[str, Any] = {}


class ErrorResponse(BaseModel):
    error: ErrorBody


class HealthOut(BaseModel):
    """`version` on the plain check, `db` on the deep check (TRD §7.3)."""

    status: Literal["ok"]
    version: str | None = None
    db: Literal["ok"] | None = None


class MeOut(BaseModel):
    """The verified user behind the token (`GET /api/v1/me`, TRD §7.3)."""

    id: UUID
    email: str | None


DocumentStatus = Literal["processing", "ready", "failed"]


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    original_filename: str
    status: DocumentStatus
    page_count: int
    chunk_count: int
    file_size_bytes: int
    error_code: str | None
    error_message: str | None
    created_at: datetime
    updated_at: datetime


class DocumentListOut(BaseModel):
    items: list[DocumentOut]


# FR-18: 1 to 120 characters after trimming.
DocumentTitle = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]


class DocumentUpdateIn(BaseModel):
    title: DocumentTitle


class SignedUrlOut(BaseModel):
    url: str
    expires_in: int
