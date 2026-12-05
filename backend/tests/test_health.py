from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.errors import MESSAGES, ErrorCode
from tests.conftest import ALLOWED_ORIGIN


def test_health_returns_ok_without_auth(client: TestClient) -> None:
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "version": "1.0.0"}


def test_deep_health_checks_the_database(client: TestClient) -> None:
    response = client.get("/health", params={"deep": 1})

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "db": "ok"}


def test_response_gets_a_generated_request_id(client: TestClient) -> None:
    response = client.get("/health")

    assert len(response.headers["X-Request-ID"]) == 32


def test_valid_incoming_request_id_is_echoed(client: TestClient) -> None:
    response = client.get("/health", headers={"X-Request-ID": "abc-123"})

    assert response.headers["X-Request-ID"] == "abc-123"


def test_unsafe_incoming_request_id_is_replaced(client: TestClient) -> None:
    response = client.get("/health", headers={"X-Request-ID": "bad id\twith spaces"})

    assert response.headers["X-Request-ID"] != "bad id\twith spaces"
    assert len(response.headers["X-Request-ID"]) == 32


def test_invalid_query_param_returns_validation_error_shape(client: TestClient) -> None:
    response = client.get("/health", params={"deep": "maybe"})

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == ErrorCode.VALIDATION_ERROR
    assert error["message"] == MESSAGES[ErrorCode.VALIDATION_ERROR]
    assert error["details"]["fields"][0]["loc"] == ["query", "deep"]


def test_unknown_route_returns_not_found_error_shape(client: TestClient) -> None:
    response = client.get("/api/v1/nope")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == ErrorCode.NOT_FOUND
    assert "X-Request-ID" in response.headers


def test_unhandled_exception_returns_internal_error_with_request_id(app: FastAPI) -> None:
    @app.get("/boom")
    async def boom() -> None:
        raise RuntimeError("secret detail that must not leak")

    with TestClient(app) as client:
        response = client.get("/boom")

    assert response.status_code == 500
    assert response.json() == {
        "error": {
            "code": "INTERNAL_ERROR",
            "message": MESSAGES[ErrorCode.INTERNAL_ERROR],
            "details": {},
        }
    }
    assert "X-Request-ID" in response.headers


def test_cors_preflight_allows_configured_origin(client: TestClient) -> None:
    response = client.options(
        "/health",
        headers={"Origin": ALLOWED_ORIGIN, "Access-Control-Request-Method": "GET"},
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == ALLOWED_ORIGIN


def test_cors_rejects_unknown_origin(client: TestClient) -> None:
    response = client.get("/health", headers={"Origin": "https://evil.example"})

    assert "access-control-allow-origin" not in response.headers


def test_cors_exposes_request_id_header(client: TestClient) -> None:
    response = client.get("/health", headers={"Origin": ALLOWED_ORIGIN})

    assert "X-Request-ID" in response.headers["access-control-expose-headers"]


def test_wrong_method_returns_not_found_error_shape(client: TestClient) -> None:
    response = client.post("/health")

    assert response.status_code == 405
    assert response.json()["error"]["code"] == ErrorCode.NOT_FOUND
