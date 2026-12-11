"""All settings come from environment variables or backend/.env (TRD §10.1)."""

from functools import lru_cache
from typing import Literal

from pydantic import PositiveInt, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

LlmProvider = Literal["ollama", "groq", "openrouter"]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    env: Literal["local", "test", "production"] = "local"
    site_url: str = "http://localhost:3000"
    # Comma separated, matched exactly by CORS (TRD §7.1).
    cors_origins: str = "http://localhost:3000"
    log_level: str = "INFO"

    supabase_url: str
    supabase_secret_key: SecretStr = SecretStr("")
    supabase_jwt_secret: SecretStr = SecretStr("")
    database_url: SecretStr
    storage_bucket: str = "pdfs"

    llm_provider: LlmProvider = "ollama"
    llm_fallback_provider: LlmProvider | Literal["none"] = "none"
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.1:8b"
    ollama_fast_model: str = "llama3.1:8b"
    groq_api_key: SecretStr = SecretStr("")
    groq_model: str = "openai/gpt-oss-120b"
    groq_fast_model: str = "openai/gpt-oss-20b"
    openrouter_api_key: SecretStr = SecretStr("")
    openrouter_model: str = "openai/gpt-oss-120b"
    openrouter_fast_model: str = "openai/gpt-oss-20b"

    embeddings_provider: Literal["fastembed", "hf_api"] = "fastembed"
    embedding_model: str = "BAAI/bge-small-en-v1.5"
    embedding_dim: int = 384
    fastembed_cache_dir: str = ".cache/fastembed"
    # None = one per CPU. Set 1 on a CPU-limited host (Render free: 0.1 CPU, sees all cores).
    embedding_threads: PositiveInt | None = None

    @field_validator("embedding_threads", mode="before")
    @classmethod
    def _empty_threads_means_auto(cls, value: object) -> object:
        return None if value == "" else value

    hf_token: SecretStr = SecretStr("")

    chunk_size: int = 1000
    chunk_overlap: int = 200
    top_k: int = 8
    min_similarity: float = 0.40
    history_messages: int = 6
    first_token_timeout_s: float = 60

    max_upload_mb: int = 20
    max_pages: int = 200
    max_docs_per_user: int = 10
    daily_message_limit: int = 50
    chat_rate_limit: str = "20/minute"
    upload_rate_limit: str = "10/hour"
    max_question_chars: int = 1000
    processing_timeout_min: int = 10
    signed_url_ttl_sec: int = 3600

    langsmith_tracing: bool = False
    langsmith_api_key: SecretStr = SecretStr("")
    langsmith_project: str = "docuchat-local"
    sentry_dsn: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]  # required fields come from the environment
