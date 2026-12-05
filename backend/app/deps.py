"""Shared FastAPI dependencies (TRD §4)."""

import asyncio
from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.auth import AuthUser, TokenVerifier, unauthenticated

# auto_error=False so a missing header gets our UNAUTHENTICATED shape, not FastAPI's.
_bearer = HTTPBearer(auto_error=False)


async def get_current_user(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> AuthUser:
    if credentials is None:
        raise unauthenticated()
    verifier: TokenVerifier = request.app.state.token_verifier
    return await asyncio.to_thread(verifier.verify, credentials.credentials)


CurrentUser = Annotated[AuthUser, Depends(get_current_user)]
