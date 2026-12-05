"""Supabase access-token verification (TRD §9.2)."""

import logging
from dataclasses import dataclass
from typing import Any, Protocol
from uuid import UUID

import jwt
from jwt.types import Options

from app.config import Settings
from app.errors import AppError, ErrorCode

logger = logging.getLogger(__name__)

AUDIENCE = "authenticated"
ASYMMETRIC_ALGORITHMS = ("ES256", "RS256")
# Cache the project's public keys; Supabase rotates them rarely.
JWKS_CACHE_SECONDS = 600
# Tolerate small clock differences between Supabase and our server, so a fresh token's
# `iat` a second "in the future" doesn't log the user out.
CLOCK_SKEW_LEEWAY_SECONDS = 10


@dataclass(frozen=True)
class AuthUser:
    id: UUID
    email: str | None


class SigningKeySource(Protocol):
    """What we need from jwt.PyJWKClient; lets tests pass a fake key source."""

    def get_signing_key_from_jwt(self, token: str) -> Any: ...


def unauthenticated() -> AppError:
    return AppError(ErrorCode.UNAUTHENTICATED, 401, headers={"WWW-Authenticate": "Bearer"})


class TokenVerifier:
    def __init__(self, jwks: SigningKeySource, hs256_secret: str) -> None:
        self._jwks = jwks
        self._hs256_secret = hs256_secret

    @classmethod
    def from_settings(cls, settings: Settings) -> "TokenVerifier":
        jwks = jwt.PyJWKClient(
            f"{settings.supabase_url}/auth/v1/.well-known/jwks.json",
            cache_keys=True,
            lifespan=JWKS_CACHE_SECONDS,
        )
        return cls(jwks, settings.supabase_jwt_secret.get_secret_value())

    def verify(self, token: str) -> AuthUser:
        """Blocking (may fetch the JWKS over HTTP): call it through asyncio.to_thread.

        Bad, expired or foreign tokens raise UNAUTHENTICATED (401). If the key server is
        unreachable we raise INTERNAL_ERROR instead, so a Supabase hiccup doesn't make the
        frontend sign the user out (FRD §4.6 signs out on 401).
        """
        try:
            claims = self._decode(token)
            email = claims.get("email")
            return AuthUser(id=UUID(claims["sub"]), email=email if isinstance(email, str) else None)
        except jwt.PyJWKClientConnectionError as exc:
            logger.error("auth: could not fetch signing keys (%s)", type(exc).__name__)
            raise AppError(ErrorCode.INTERNAL_ERROR, 500) from exc
        except (jwt.PyJWTError, KeyError, ValueError) as exc:
            logger.info("auth: rejected token (%s)", type(exc).__name__)
            raise unauthenticated() from exc

    def _decode(self, token: str) -> dict[str, Any]:
        alg = jwt.get_unverified_header(token).get("alg")
        options: Options = {"require": ["sub", "exp", "aud"]}
        if alg in ASYMMETRIC_ALGORITHMS:
            key = self._jwks.get_signing_key_from_jwt(token).key
            return jwt.decode(
                token,
                key,
                algorithms=[alg],
                audience=AUDIENCE,
                options=options,
                leeway=CLOCK_SKEW_LEEWAY_SECONDS,
            )
        # Only local Supabase CLI or legacy projects sign user tokens with HS256 (TRD §9.2).
        if alg == "HS256" and self._hs256_secret:
            return jwt.decode(
                token,
                self._hs256_secret,
                algorithms=["HS256"],
                audience=AUDIENCE,
                options=options,
                leeway=CLOCK_SKEW_LEEWAY_SECONDS,
            )
        raise jwt.InvalidAlgorithmError(f"unsupported alg {alg!r}")
