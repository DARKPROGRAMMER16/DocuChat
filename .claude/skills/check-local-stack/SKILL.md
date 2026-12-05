---
name: check-local-stack
description: Check that the DocuChat local dev stack is running (Docker, Supabase, Ollama, backend, frontend) and explain what to start or fix. Use when something "isn't working", before end-to-end testing, or when asked if everything is up.
---

# Check the local stack

Run each check and report a short table: service, status, fix.

| Service | Check | If down |
|---|---|---|
| Docker | `docker info >/dev/null 2>&1` | Open Docker Desktop, wait for the whale |
| Supabase | `supabase status` (repo root) | `supabase start`; port clash → `supabase stop --all` |
| Tables | `supabase status` OK and Studio (http://127.0.0.1:54323) shows documents/chunks/messages/usage_daily | `supabase db reset` (ask first: it wipes local data) |
| Ollama | `curl -s -m 3 http://localhost:11434` prints "Ollama is running"; `ollama list` has the model in `OLLAMA_MODEL` | Open the Ollama app; `ollama pull llama3.1:8b` |
| Backend | `curl -s -m 3 http://localhost:8000/health` (and `?deep=1` once implemented) | `cd backend && uv run uvicorn app.main:app --reload --port 8000` |
| Frontend | `curl -s -o /dev/null -w '%{http_code}' -m 5 http://localhost:3000` | `cd frontend && npm run dev` |

Never print the keys from `supabase status` or any `.env` file into the chat. For other symptoms see the troubleshooting table in `docs/GUIDE.md` Part 10.
