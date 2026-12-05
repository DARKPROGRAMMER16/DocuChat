# DocuChat

Chat with your PDFs: upload a PDF, ask questions, get streamed answers with page citations. A weekend portfolio project (LangChain RAG) built by Rajat on a MacBook (Apple Silicon, 16 GB).

## Source of truth: `docs/`

Read the relevant doc before writing code. If the code and the docs disagree, the docs win; if a doc is wrong or outdated, say so and propose an edit to the doc rather than silently diverging.

- [docs/PRD.md](docs/PRD.md): why and what. Scope, user stories (US-xx), what is out of scope for v1.
- [docs/FRD.md](docs/FRD.md): how each screen behaves, functional requirements (FR-xx), every error code and message (§7), acceptance checklist (§9).
- [docs/TRD.md](docs/TRD.md): how to build it. Architecture and decisions D1 to D10 (§2), folder layout (§4), DB schema (§5), API (§7), RAG pipeline (§8), auth (§9), env vars (§10), tests (§13), day-by-day plan (§14).
- [docs/GUIDE.md](docs/GUIDE.md): step-by-step setup and run instructions, plus troubleshooting (Part 10).

When building a feature, work through TRD §14 in order and finish each task's "done when" check before moving on.

## Stack

| Part | Tech | Local URL |
|---|---|---|
| `frontend/` | Next.js 16 (App Router, `src/`, TypeScript), React 19, Tailwind 4, shadcn/ui, TanStack Query, `@supabase/ssr` | http://localhost:3000 |
| `backend/` | Python 3.12 via `uv`, FastAPI, SQLAlchemy async + asyncpg + pgvector, LangChain (core, text-splitters, ollama, groq, openai), FastEmbed, PyMuPDF | http://localhost:8000 (`/docs` for Swagger) |
| `supabase/` | Supabase CLI: Postgres + pgvector, Auth, Storage (private `pdfs` bucket). Config is `supabase/config.jsonc` | API :54321, DB :54322, Studio :54323, Mailpit :54324 |
| Models | Chat: Ollama `llama3.1:8b` locally, Groq `openai/gpt-oss-120b` in prod, OpenRouter as fallback. Embeddings: `BAAI/bge-small-en-v1.5` (384 dims) via FastEmbed everywhere | Ollama :11434 |
| Deploy | Vercel (frontend), Render Docker free tier (backend), Supabase cloud | |

## Commands

```bash
# Every session: open Docker Desktop and Ollama first
supabase start                 # from repo root; `supabase status` shows URLs and keys
supabase db reset              # re-apply supabase/migrations/*.sql (wipes local data)
supabase migration new <name>  # new migration file; never edit an applied one in prod

# Backend (run from backend/)
uv sync
uv run uvicorn app.main:app --reload --port 8000
uv run pytest -q
uv run ruff check . && uv run ruff format .
uv run mypy app
uv run --env-file .env python scripts/check_llm.py         # LLM connection check
uv run --env-file .env python scripts/check_embeddings.py  # embedding check
uv add <pkg> / uv add --dev <pkg>                          # never pip install

# Frontend (run from frontend/)
npm run dev
npm run lint && npm run build
npx shadcn@latest add <component>
```

## Conventions

**General**
- Monorepo, one git repo at the root. Commit small, with clear messages. Don't push unless Rajat asks.
- Secrets live only in `backend/.env` and `frontend/.env.local` (both git-ignored). Never read secret values back into chat, never commit them, never hard-code keys. When you add an env var, add it to the matching `.env.example` and to TRD §10.
- Model names (Groq, OpenRouter) change often: check the provider's models page before changing them.

**Backend** (`backend/app/`, layout in TRD §4)
- Routers stay thin; logic lives in `app/services/`. Config only through `app/config.py` (pydantic-settings), never `os.environ` in app code.
- Every query filters by the `user_id` from the verified JWT (TRD D2, §12). Another user's ids return 404, never 403.
- Errors use `AppError(code, status, message)` and the exact codes and texts in FRD §7; response shape `{"error": {"code", "message", "details"}}`.
- Async all the way; CPU work (PDF parsing, embeddings) goes through `asyncio.to_thread`.
- Use our own `chunks` table and SQL (TRD D3), not LangChain's PGVector store. Chunks never span pages (D5).
- Use `import pymupdf` (the `fitz` alias is deprecated in the installed version; the TRD snippets say `fitz`, same API).
- Never log PDF text, questions or answers; log ids, lengths, timings, scores (TRD §12).
- Tests in `backend/tests/` with pytest-asyncio (`asyncio_mode = "auto"`); fake LLM via `GenericFakeChatModel`. Ruff line length 100.

**Frontend** (`frontend/src/`, layout in TRD §4)
- Next.js 16 differs from older versions: see `frontend/AGENTS.md`, and read `node_modules/next/dist/docs/` before using an API you're unsure of. Route protection lives in `src/proxy.ts` (not `middleware.ts`).
- The browser talks to Supabase only for auth; all data goes through the backend API with `Authorization: Bearer <token>` (TRD D1).
- Only `NEXT_PUBLIC_*` vars in the browser, and only the publishable key, never the secret key.
- shadcn/ui components live in `src/components/ui/` (style `base-nova`, Base UI primitives). Add them with the CLI, then edit freely.
- Markdown answers via `react-markdown` + `remark-gfm`, no raw HTML (TRD §11).
- API types in `src/types/api.ts` mirror `backend/app/schemas.py`; change both together.

## Status

Setup done through TRD §14 task 1.2: local Supabase runs with the init migration applied (tables, private `pdfs` bucket, pgvector), and the local keys are in `backend/.env` and `frontend/.env.local`. Next: task 1.3 (backend skeleton: `config.py`, `db.py`, `errors.py`, `main.py`, `/health`).
