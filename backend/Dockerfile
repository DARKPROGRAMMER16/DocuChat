# DocuChat API image for Render (TRD §16.2). Build from backend/: docker build -t docuchat-api .
# Python patch and uv pinned so a rebuild gets the same image.
FROM python:3.12.16-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    FASTEMBED_CACHE_DIR=/app/models \
    PATH="/app/.venv/bin:$PATH"

COPY --from=ghcr.io/astral-sh/uv:0.11.21 /uv /usr/local/bin/uv

WORKDIR /app

# Dependencies first, so code changes don't reinstall them.
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

# Bake the embedding model into the image so a cold start doesn't download it (TRD §16.2).
# Must match EMBEDDING_MODEL (TRD §10.1): changing it means re-indexing every document.
ARG EMBEDDING_MODEL=BAAI/bge-small-en-v1.5
# chmod in the same layer: some cache files are written root-only, and the app runs as `app`.
RUN python -c "from fastembed import TextEmbedding; TextEmbedding('${EMBEDDING_MODEL}', cache_dir='/app/models')" \
    && chmod -R a+rX /app/models

COPY app ./app

# Run as an unprivileged user. Code and model stay root-owned and world-readable: FastEmbed
# only reads the baked cache, so no chown (which would copy the 65 MB model into a new layer).
RUN useradd --create-home --uid 10001 app
USER app

EXPOSE 8000
# Render sets PORT. Uvicorn is started directly (not through `uv run`) to save memory on the
# 512 MB free instance. --proxy-headers trusts Render's proxy for the scheme and client IP; the
# client can still spoof X-Forwarded-For, so the IP is for logs only (limits key on user id, §12).
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
