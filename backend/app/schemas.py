"""Pydantic request/response models (TRD §7). Mirrored in frontend/src/types/api.ts."""

from typing import Any, Literal

from pydantic import BaseModel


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
