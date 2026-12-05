import time
from typing import Any

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app.auth import CLOCK_SKEW_LEEWAY_SECONDS, TokenVerifier
from app.errors import MESSAGES, AppError, ErrorCode
from tests.tokens import TEST_JWT_SECRET, USER_A, USER_B, auth_header, claims_for, make_token


class FakeSigningKey:
    def __init__(self, key: Any) -> None:
        self.key = key


class FakeJwks:
    """Stands in for jwt.PyJWKClient: serves one public key, or fails like a network error."""

    def __init__(self, public_key: Any = None, unreachable: bool = False) -> None:
        self.public_key = public_key
        self.unreachable = unreachable

    def get_signing_key_from_jwt(self, token: str) -> FakeSigningKey:
        if self.unreachable:
            raise jwt.PyJWKClientConnectionError("connection refused")
        return FakeSigningKey(self.public_key)


def assert_unauthenticated(response: Any) -> None:
    assert response.status_code == 401
    assert response.json()["error"]["code"] == ErrorCode.UNAUTHENTICATED
    assert response.json()["error"]["message"] == MESSAGES[ErrorCode.UNAUTHENTICATED]
    assert response.headers["WWW-Authenticate"] == "Bearer"


def test_protected_route_returns_401_without_token(client: TestClient) -> None:
    assert_unauthenticated(client.get("/api/v1/me"))


def test_protected_route_returns_user_for_valid_token(client: TestClient) -> None:
    response = client.get("/api/v1/me", headers=auth_header(make_token(USER_A)))

    assert response.status_code == 200
    assert response.json() == {"id": str(USER_A), "email": "a@example.com"}


def test_tokens_for_different_users_resolve_to_different_ids(client: TestClient) -> None:
    response = client.get("/api/v1/me", headers=auth_header(make_token(USER_B)))

    assert response.json()["id"] == str(USER_B)


@pytest.mark.parametrize(
    "token",
    [
        pytest.param(make_token(exp=int(time.time()) - 10), id="expired"),
        pytest.param(make_token(secret="some-other-secret-that-is-32-chars-long"), id="bad-sig"),
        pytest.param(make_token(aud="anon"), id="wrong-audience"),
        pytest.param(make_token(sub="not-a-uuid"), id="sub-not-uuid"),
        pytest.param(
            jwt.encode(
                {k: v for k, v in claims_for(USER_A).items() if k != "sub"},
                TEST_JWT_SECRET,
                algorithm="HS256",
            ),
            id="no-sub",
        ),
        pytest.param(jwt.encode(claims_for(USER_A), "", algorithm="none"), id="alg-none"),
        pytest.param("not.a.jwt", id="garbage"),
    ],
)
def test_bad_tokens_return_401(client: TestClient, token: str) -> None:
    assert_unauthenticated(client.get("/api/v1/me", headers=auth_header(token)))


def test_hs256_is_rejected_when_no_secret_is_configured() -> None:
    verifier = TokenVerifier(FakeJwks(), hs256_secret="")

    with pytest.raises(AppError) as excinfo:
        verifier.verify(make_token())

    assert excinfo.value.code == ErrorCode.UNAUTHENTICATED


def test_es256_token_is_verified_with_the_jwks_key() -> None:
    private_key = ec.generate_private_key(ec.SECP256R1())
    token = jwt.encode(claims_for(USER_A), private_key, algorithm="ES256")
    verifier = TokenVerifier(FakeJwks(private_key.public_key()), hs256_secret="")

    assert verifier.verify(token).id == USER_A


def test_es256_token_signed_by_another_key_is_rejected() -> None:
    signer = ec.generate_private_key(ec.SECP256R1())
    other = ec.generate_private_key(ec.SECP256R1())
    token = jwt.encode(claims_for(USER_A), signer, algorithm="ES256")
    verifier = TokenVerifier(FakeJwks(other.public_key()), hs256_secret="")

    with pytest.raises(AppError) as excinfo:
        verifier.verify(token)

    assert excinfo.value.code == ErrorCode.UNAUTHENTICATED


def test_unreachable_key_server_is_internal_error_not_401() -> None:
    signer = ec.generate_private_key(ec.SECP256R1())
    token = jwt.encode(claims_for(USER_A), signer, algorithm="ES256")
    verifier = TokenVerifier(FakeJwks(unreachable=True), hs256_secret="")

    with pytest.raises(AppError) as excinfo:
        verifier.verify(token)

    assert excinfo.value.code == ErrorCode.INTERNAL_ERROR


def test_token_issued_slightly_in_the_future_is_accepted(client: TestClient) -> None:
    future = int(time.time()) + CLOCK_SKEW_LEEWAY_SECONDS // 2
    token = make_token(iat=future)

    assert client.get("/api/v1/me", headers=auth_header(token)).status_code == 200


def test_non_string_email_claim_is_ignored(client: TestClient) -> None:
    token = make_token(email=["not", "a", "string"])

    response = client.get("/api/v1/me", headers=auth_header(token))

    assert response.status_code == 200
    assert response.json()["email"] is None
