---
name: build-trd-task
description: Build one task from the DocuChat day-by-day plan in docs/TRD.md §14 (e.g. "build task 1.3", "do the next TRD task"), following the TRD spec and finishing with the task's "done when" check.
---

# Build a TRD task

1. Find the task row in `docs/TRD.md` §14. If no number was given, pick the first task whose "done when" check doesn't pass yet (look at what already exists in `backend/`, `frontend/`, `supabase/`).
2. Find the files for that task in `docs/GUIDE.md` (5.7 backend table, 6.5 frontend table) and read every TRD and FRD section they cite. Error codes and messages come from FRD §7, env vars from TRD §10.
3. Create a branch from `main` named `feat/<task>-<slug>` (see Git workflow in CLAUDE.md), then state in two or three lines what you will create or change before writing code.
4. Build it following `CLAUDE.md` conventions (thin routers, `user_id` filter on every query, config via `app/config.py`, no secrets in code).
5. Add or update tests for the task where TRD §13.2 lists them. If the task's tests are thin or you are unsure what to cover, run the `test-writer` agent for the task.
6. Run checks: `pre-commit run --all-files` and `pre-commit run --all-files --hook-stage pre-push`; for frontend changes also `npm run build`.
7. Run the task's "done when" check (GUIDE has the exact curl or browser steps). If it needs something only Rajat can do (a browser login, a key), say exactly what to run.
8. Run the `trd-reviewer` agent on the branch's changes (`git diff main...HEAD` plus uncommitted work), naming the task and the TRD/FRD sections it touches. Fix every must-fix and should-fix finding (a bug gets a failing test first), then repeat steps 6 and 7 for what you changed. If you disagree with a finding, say why in the PR description instead of silently skipping it. List the findings and what you did about each in the PR's "How I checked it".
9. Commit with a Conventional Commit message (never `--no-verify`), then ship it as described under "Shipping" in `CLAUDE.md` (push, PR, wait for green CI, squash-merge). Summarise what changed and what the next task is.
