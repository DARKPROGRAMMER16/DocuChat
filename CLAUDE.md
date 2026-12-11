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
npm run lint && npm run typecheck && npm test && npm run build
npm run format                 # Prettier
npx shadcn@latest add <component>

# Git hooks (repo root). Installed with `pre-commit install`; runs on commit and push.
pre-commit run --all-files                         # commit checks on everything
pre-commit run --all-files --hook-stage pre-push   # type checks + unit tests
```

## Git workflow

- `main` always works. One branch per TRD task, named `<type>/<task>-<slug>`, e.g. `feat/1.5-upload-endpoint`, `fix/citation-parsing`, `chore/ci`.
- Commit messages follow Conventional Commits: `feat:`, `fix:`, `test:`, `docs:`, `refactor:`, `chore:`, `ci:`. Imperative, under 72 chars, e.g. `feat: add PDF upload validation`.
- Small commits; one TRD task per pull request, using `.github/pull_request_template.md`. Merge only when CI is green and the task's "done when" check passes.
- Review (Rajat's standing instruction): before committing a TRD task or a non-trivial fix, Claude runs the `trd-reviewer` agent on the branch's changes and fixes its must-fix and should-fix findings (or explains in the PR why not). `test-writer` is optional: use it when a task's tests are thin or to write the failing test for a bug.
- Shipping (Rajat's standing instruction): when a branch's work is done and reviewed, Claude pushes it, opens the PR with `gh pr create`, waits for CI with `gh pr checks <n> --watch`, and if every check passes (and the "done when" check passed) merges with `gh pr merge <n> --squash --delete-branch`, then pulls `main`. If CI fails, fix the cause and push again; never merge red or with checks still pending.
- Hooks: on commit, ruff (backend), Prettier + ESLint (frontend), gitleaks and file hygiene run on changed files. On push, mypy, pytest, tsc and Vitest run. Never bypass them with `--no-verify`; fix the cause.
- CI (`.github/workflows/ci.yml`) runs the same checks plus the frontend build and a full-history secret scan.

## Conventions

**General**
- Monorepo, one git repo at the root. Commit small, with clear messages. Push only as part of the shipping flow above, never straight to `main`.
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
- pytest-asyncio runs in `asyncio_mode = "auto"`. Ruff line length 100; Prettier formats the frontend.

**Frontend** (`frontend/src/`, layout in TRD §4)
- Next.js 16 differs from older versions: see `frontend/AGENTS.md`, and read `node_modules/next/dist/docs/` before using an API you're unsure of. Route protection lives in `src/proxy.ts` (not `middleware.ts`).
- The browser talks to Supabase only for auth; all data goes through the backend API with `Authorization: Bearer <token>` (TRD D1).
- Only `NEXT_PUBLIC_*` vars in the browser, and only the publishable key, never the secret key.
- shadcn/ui components live in `src/components/ui/` (style `base-nova`, Base UI primitives). Add them with the CLI, then edit freely.
- Markdown answers via `react-markdown` + `remark-gfm`, no raw HTML (TRD §11).
- API types in `src/types/api.ts` mirror `backend/app/schemas.py`; change both together.

## Coding rules

**Everywhere**
- Clear names over comments; comments explain *why* (cite the TRD/FRD section), not *what*.
- Small functions with one job. Keep it simple: build what the TRD asks for now, no speculative abstractions.
- No magic values: tunables come from settings, fixed strings (error codes, `NOT_FOUND_TEXT`) are named constants.
- Validate at the edges (Pydantic, zod) and fail loudly: no bare `except`/`except: pass`; catch specific errors, log with context, map to FRD §7 codes.
- Keep pure logic (citation parsing, chunk splitting, prompt building) free of I/O so it is easy to unit test.
- Delete dead code instead of commenting it out. A TODO must say why.

**Python**
- Type hints on every function (mypy clean). Pydantic models for every request/response, never raw dicts.
- Layers: router (HTTP only) → service (logic) → DB queries. Shared things come in through `Depends`, not globals.
- SQL uses bound parameters (`:user_id`), never f-strings. `logging`, never `print`, in `app/`.

**TypeScript / React**
- Strict TypeScript, no `any` (use `unknown` and narrow). Server Components by default; `"use client"` only where state or events are needed.
- Small components, one per file; data fetching in hooks, components only render. TanStack Query owns server data, `useState` only UI state.
- Every data view handles loading (skeleton), error (message + retry) and empty states, as described in the FRD.
- Accessible by default: real buttons, labelled inputs, `aria-label` on icon buttons, keyboard reachable.

## Testing

- Each TRD task ships with its tests in the same branch. When fixing a bug, first write a test that reproduces it.
- Backend (`backend/tests/`, pytest): unit tests for pure logic; API tests with `TestClient`/`httpx` against the local Supabase Postgres, a fake LLM (`GenericFakeChatModel`) and mocked storage. The must-have list is TRD §13.2.
- Frontend (`frontend/src/**/*.test.ts(x)`, Vitest + React Testing Library, jsdom): test logic that breaks easily (`lib/sse.ts`, `lib/api.ts` 401 retry, upload states, citation chips). Query by role/label, not CSS classes. Plain layout screens are checked by hand against FRD §9.
- Test names state the behaviour: `test_user_b_gets_404_on_user_a_document`. Arrange, act, assert; one behaviour per test.

## Status

Setup done through TRD §14 task 1.2: local Supabase runs with the init migration applied (tables, private `pdfs` bucket, pgvector), and the local keys are in `backend/.env` and `frontend/.env.local`. Task 1.3 done: backend skeleton (`config.py`, `db.py`, `errors.py`, `log_config.py`, app factory in `main.py` with CORS and `X-Request-ID`, `/health` and `/health?deep=1`). Task 1.4 done: `auth.py` (`TokenVerifier`: ES256/RS256 via JWKS, HS256 only when `SUPABASE_JWT_SECRET` is set), `deps.py` (`CurrentUser`), `GET /api/v1/me`; local Supabase issues ES256 tokens and has email confirmation off; tests mint HS256 tokens with `tests/tokens.py` (users A and B). Task 1.5 done: `services/pdf.py` (validation), `services/storage.py` (`SupabasePdfStorage`, `PdfStorage` protocol), `services/documents.py`, `routers/documents.py` (upload, list + stuck sweep, get, rename, delete, signed file URL), upload rate limit in `deps.py`; tests use `tests/fakes.py` (`FakeStorage`), `tests/db.py` (`run_sql`, auth users) and `tests/pdfs.py`. Uploads stay `processing` until ingestion exists. Task 1.6 done: `services/embeddings.py` (`Embedder`, FastEmbed/HF API, loaded and warmed at startup), `services/ingestion.py` (`Ingestor`, one at a time; NO_TEXT / PROCESSING_ERROR), startup stuck sweep; `create_app(embedder=...)` lets tests inject `FakeEmbedder`. Real 50-page PDF ingests in ~4.5 s locally. Task 1.7 done: `prompts.py`, `citations.py`, `retrieval.py`, `llm.py` (`LlmClient`, fallback, rewrite), `usage.py`, `chat_service.py` (`prepare_turn` + `ChatService.stream` producer/queue with pings), `routers/chat.py`, `GET /me/usage`; tests inject `FakeLlm` via `create_app(llm_factory=...)`. Task 1.8 done: every TRD §13.2 must-have (1-11) has a test; upload 422 errors are also tested through the API. RAG eval (TRD §8.8) in `backend/evals/` (`run_eval.py`, `cases.jsonl` drafted from Rajat's 3 PDFs; PDFs and reports git-ignored): with TOP_K=8 / MIN_SIMILARITY=0.40, correct page 20/21, not-found 9/9; the threshold can't separate off-topic questions, the prompt does. `citations.py` also parses citations with the copied context label, e.g. `[p. 4, Source 1]`. Task 2.1 done: `components/providers.tsx` (TanStack Query, next-themes following the system theme per FR-63, Sonner `Toaster`) wrapped in the root layout with DocuChat metadata and viewport; `vitest.setup.ts` stubs `matchMedia` for jsdom; placeholder home page until 2.6. Task 2.2 done: `lib/supabase/{client,server}.ts` (server awaits `connection()`: `cacheComponents` is on, so per-request reads go inside `<Suspense>`), `proxy.ts` + pure `lib/auth/routes.ts`, `lib/auth/{actions,errors,schemas}.ts`, `(auth)` pages (login, signup, forgot/reset password), `auth/callback/route.ts`, `(app)` shell with `TopBar`/`UserMenu` (logout clears the Query cache), placeholder `/documents`. Local email confirmation is off, so sign-up signs in directly; the form also handles the "check your email" case. After a `trd-reviewer` pass on 2.1/2.2 (fix branch `fix/auth-review`): `safeNextPath` resolves the URL (blocks `/\t/evil.com`), the callback logic lives in `lib/auth/callback.ts` and also accepts `token_hash` email links (templates in `supabase/templates/`), forgot-password always shows the same text, logout is local-scope, and the server password minimum is 8. Task 2.3 done: `lib/api.ts` (token, `ApiError`, 401 refresh + one retry, then `lib/auth/session.ts` signs out to `/login?next=…&session=expired`; `shouldRetryQuery`: no retries on 4xx), `lib/upload.ts` (XHR with progress), pure `lib/documents.ts`, `types/api.ts`, hooks (`useDocuments` polls the list and keeps in-flight uploads in the `["documents"]` cache, `useUpload`, `useDocumentActions`, `useUsage`), `components/documents/*`, `UsageIndicator`, `documents/layout.tsx` + `DocumentsShell` (mounts the list once and picks the mobile pane from `useSelectedLayoutSegment`; never render a data component twice for two breakpoints: the copies hydrate at different times and break hydration). With `cacheComponents`, client components that read the URL sit in `<Suspense>` and must not call `Date.now()` during render. Task 2.4 done: `lib/sse.ts` (`streamChat` through `apiFetch`, zod-checked events; `StreamReadError` = failed after the server accepted the question), pure `lib/chat.ts`, `useMessages` (infinite query, no focus refetch), `useChatStream` (draft answer in state; finished, failed and stopped answers written into the `["messages", id]` cache; any broken stream aborts so the server saves "stopped"), `components/chat/*` (status from the `["documents"]` list cache; Markdown links and images render as text). History returns abandoned placeholders older than `IN_FLIGHT_GRACE_S` as `error` so they get Retry. Task 2.5 done: checked at 360/768/1024/1440 px (no sideways scroll, even with wide tables, code and long words), light and dark, keyboard and labels; below `lg` the shadcn `Button`/`Input`/menu items are 44 px (FR-61); after a delete, focus goes to the "My PDFs" heading; Markdown tables and code are focusable scroll regions. Task 2.6 done: landing page `/` (FRD §3.1) from `components/landing/*`; the header reads the session inside `<Suspense>` (guests: Log in + Get started; logged in: Go to my PDFs); logout now goes to `/` (PRD AC4). After 2.6 (Rajat's request, FRD FR-63 updated): the avatar menu has Theme: System / Light / Dark (`ThemeChoice`, next-themes, kept in localStorage). Task 3.1 done: cloud project `DocuChat` (ref `xtzyydkrrgxoivnosvcy`, Seoul `ap-northeast-2`; Render goes in Singapore), init migration pushed with `supabase db push --remote` (tables with RLS, private `pdfs` bucket, pgvector verified); Google provider on (Google OAuth app in Testing mode: publish it before the public demo); default email templates (editing them needs custom SMTP, TRD §16.1); Site URL and redirect URLs were localhost until 3.4. Task 3.2 done: Groq and OpenRouter keys in `backend/.env` (OpenRouter account is free tier with a $1 limit), both serve `openai/gpt-oss-120b`/`-20b` (no `:free` variants any more); the same question through the real pipeline gave the same answer and not-found from both (Groq ~0.7 s, OpenRouter ~1.3 s to first token). gpt-oss cites with full-width brackets (`【p. 5】`, `【Source 1 | p. 5】`), which `citations.py` now parses. Task 3.3: `backend/Dockerfile` (+ `.dockerignore`; Python and uv pinned, model baked at `/app/models`, non-root, uvicorn started directly) tested with `docker run --memory=512m`: ~285 MB idle, ~400 MB peak ingesting a 200-page PDF; `EMBEDDING_BATCH_SIZE` lowered 32 → 8 because 32 was OOM-killed at 512 MB. `FASTEMBED_CACHE_DIR` must be `/app/models` in the container (the local `.cache/fastembed` fails). Render service in Singapore. Task 3.3 done: backend live at https://docuchat-9xmf.onrender.com (`/health?deep=1` ok). Task 3.4 done (2026-12-11): `WakingBanner` (FRD §3.5, TRD §11; `lib/serverWake.ts`, `useServerStatus`) on protected pages, `ServerWarmUp` ping on landing/auth; production build checked with the real URLs (no localhost in the bundle). Frontend live at https://docu-chat-beta-weld.vercel.app. Render `CORS_ORIGINS`/`SITE_URL`, Vercel `NEXT_PUBLIC_SITE_URL` and the Supabase Site URL and redirect URLs point at that domain; cloud email confirmation is on, and live sign-up → confirm email → upload → cited answer works. `EMBEDDING_THREADS=1` on Render (PR #29); a 32-page PDF still takes about 2–3 min to ingest there. Task 3.5 done (2026-12-11): Sentry in both apps (`app/observability.py`, `src/instrumentation-client.ts`; no request bodies, LLM text, SQL params, frame variables or exception messages sent) and LangSmith (`docuchat-prod`) live; all 17 FRD §9 checks pass (T4 target relaxed for the free tier, PR #32); Google OAuth app published. gpt-oss's 【p. N】 brackets display as [p. N] (PR #33). Task 3.6 done: README with demo GIF, architecture diagram, decisions and limitations; images in `docs/images/`. Left for Rajat: the LinkedIn post. `/privacy` page (FRD §3.1a, footer link) added because Google requires a privacy policy URL to publish the OAuth app; account deletion requests go through GitHub issues.
