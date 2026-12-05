# Claude Code config for DocuChat

| Path | What it is | Committed? |
|---|---|---|
| `../CLAUDE.md` | Project memory: points to `docs/` as source of truth, stack, commands, conventions | yes |
| `settings.json` | Shared permissions: allows routine test, lint, format and build commands, asks before push or DB resets, blocks reading `.env` files and skipping git hooks | yes |
| `settings.local.json` | Your personal overrides (create it if you want; git-ignored) | no |
| `skills/` | Reusable workflows Claude can load, one folder per skill with a `SKILL.md` | yes |
| `agents/` | Subagents with their own prompt and tools, one `.md` file each | yes |

## Starter skills

- `build-trd-task`: build one task from TRD §14 (for example "build task 1.3") and run its "done when" check.
- `check-local-stack`: check Docker, Supabase, Ollama, backend and frontend are up, and say what to start.

## Agents

| Agent | Use it | Edits files? |
|---|---|---|
| `trd-reviewer` | Before committing a task: reviews the diff against the TRD/FRD (user_id filtering, error codes, secrets, RAG rules) | No |
| `test-writer` | After building a task, or before fixing a bug: writes and runs the TRD §13.2 tests (pytest, Vitest) | Tests only |
| `rag-evaluator` | From task 1.7, after changing chunking, retrieval, prompts or models: scores answers against `backend/evals/cases.jsonl` (TRD §8.8) | `backend/evals/` only |

Ask for one by name, e.g. "use the test-writer agent for task 1.3".

### Per-task flow

1. `build-trd-task` builds the task.
2. `test-writer` fills in the task's tests.
3. `trd-reviewer` checks spec drift; `/code-review` hunts bugs; `/security-review` for auth, upload or storage changes.
4. From task 1.7: `rag-evaluator`.
5. Commit; hooks and CI are the final gate.

## Adding your own

A skill is `skills/<name>/SKILL.md` with frontmatter:

```markdown
---
name: my-skill
description: When Claude should use this skill (this line decides when it triggers).
---

Step-by-step instructions...
```

An agent is `agents/<name>.md`:

```markdown
---
name: my-agent
description: When to use this agent.
tools: Read, Grep, Glob, Bash
---

The agent's system prompt...
```

Ideas for later: a `ui-checker` agent for the Day 2 responsive and accessibility pass (FRD §9), a `deploy-check` skill for GUIDE Part 9, and a hook in `settings.json` that runs `ruff format` after Python edits.
