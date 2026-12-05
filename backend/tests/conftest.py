"""Shared fixtures. DB tests use the local Supabase Postgres (`supabase start`, TRD §13.2)."""

from collections.abc import Iterator

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.config import Settings, get_settings
from app.main import create_app
from tests.tokens import TEST_JWT_SECRET

ALLOWED_ORIGIN = "http://localhost:3000"


@pytest.fixture
def settings() -> Settings:
    return get_settings().model_copy(
        update={
            "env": "test",
            "cors_origins": ALLOWED_ORIGIN,
            "supabase_jwt_secret": SecretStr(TEST_JWT_SECRET),
        }
    )


@pytest.fixture
def app(settings: Settings) -> FastAPI:
    return create_app(settings)


@pytest.fixture
def client(app: FastAPI) -> Iterator[TestClient]:
    # The context manager runs the lifespan, which creates the DB engine.
    with TestClient(app) as test_client:
        yield test_client
