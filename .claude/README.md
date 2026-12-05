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

## Starter agents

- `trd-reviewer`: reviews a diff against the TRD/FRD (user_id filtering, error codes, secrets, RAG rules). Ask "use the trd-reviewer agent on my changes".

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

Ideas for later: a `rag-eval` skill that runs the TRD §8.8 question set against your test PDFs, a `deploy-check` skill for GUIDE Part 9, and a hook in `settings.json` that runs `ruff format` after Python edits.
