"""Mint Supabase-style access tokens for tests (TRD §13.2: HS256 for users A and B)."""

import time
from typing import Any
from uuid import UUID

import jwt

TEST_JWT_SECRET = "test-jwt-secret-for-unit-tests-only-32+chars"
USER_A = UUID("00000000-0000-4000-8000-00000000000a")
USER_B = UUID("00000000-0000-4000-8000-00000000000b")


def claims_for(user_id: UUID, **overrides: Any) -> dict[str, Any]:
    now = int(time.time())
    claims: dict[str, Any] = {
        "sub": str(user_id),
        "aud": "authenticated",
        "role": "authenticated",
        "email": f"{user_id.hex[-1]}@example.com",
        "iat": now,
        "exp": now + 3600,
    }
    claims.update(overrides)
    return claims


def make_token(user_id: UUID = USER_A, secret: str = TEST_JWT_SECRET, **overrides: Any) -> str:
    return jwt.encode(claims_for(user_id, **overrides), secret, algorithm="HS256")


def auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}
