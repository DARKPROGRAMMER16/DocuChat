"""Shared fixtures. DB tests use the local Supabase Postgres (`supabase start`, TRD §13.2)."""

from collections.abc import Iterator

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.config import Settings, get_settings
from app.deps import get_storage
from app.main import create_app
from tests.db import ensure_auth_user, reset_user_data
from tests.fakes import FakeEmbedder, FakeLlm, FakeStorage
from tests.tokens import TEST_JWT_SECRET, USER_A, USER_B

ALLOWED_ORIGIN = "http://localhost:3000"


@pytest.fixture
def settings() -> Settings:
    return get_settings().model_copy(
        update={
            "env": "test",
            # Never send test errors to a real project, even with a DSN in the local .env.
            "sentry_dsn": "",
            "cors_origins": ALLOWED_ORIGIN,
            "supabase_jwt_secret": SecretStr(TEST_JWT_SECRET),
        }
    )


@pytest.fixture
def storage() -> FakeStorage:
    return FakeStorage()


@pytest.fixture
def embedder() -> FakeEmbedder:
    return FakeEmbedder()


@pytest.fixture
def llm() -> FakeLlm:
    return FakeLlm()


@pytest.fixture
def app(settings: Settings, storage: FakeStorage, embedder: FakeEmbedder, llm: FakeLlm) -> FastAPI:
    app = create_app(settings, embedder=embedder, llm_factory=llm)  # type: ignore[arg-type]
    app.dependency_overrides[get_storage] = lambda: storage
    return app


@pytest.fixture
def users(settings: Settings) -> Iterator[None]:
    """Users A and B exist in auth.users and start with no documents and no usage."""
    for user_id in (USER_A, USER_B):
        ensure_auth_user(settings, user_id)
        reset_user_data(settings, user_id)
    yield
    for user_id in (USER_A, USER_B):
        reset_user_data(settings, user_id)


@pytest.fixture
def client(app: FastAPI) -> Iterator[TestClient]:
    # The context manager runs the lifespan, which creates the DB engine.
    with TestClient(app) as test_client:
        yield test_client
