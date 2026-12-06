## What

<!-- One or two sentences. Which TRD task is this? e.g. "TRD §14 task 1.5: upload endpoint" -->

## Why

<!-- Link the PRD user story (US-xx) or FRD requirement (FR-xx) this delivers. -->

## How I checked it

- [ ] The task's "done when" check from TRD §14 passes (describe it below)
- [ ] Tests added or updated (TRD §13.2), and `pytest` / `npm test` pass
- [ ] Lint, format and type checks pass (pre-commit and pre-push hooks)
- [ ] `trd-reviewer` run on the branch; each finding fixed or explained below

<!-- Commands you ran, curl output, or screenshots for UI changes -->

## Checklist

- [ ] Every new query filters by `user_id`
- [ ] Error codes and messages match FRD §7
- [ ] No secrets in code; new env vars added to `.env.example` and TRD §10
- [ ] Docs updated if behaviour or a decision changed
