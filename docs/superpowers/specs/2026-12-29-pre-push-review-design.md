# Local review before push: design

## Intent

Claude gets a review from a clean session before it pushes, fixes what is real, and only then opens a pull request. CI review and tests stay as the last check. This is the first step towards an "AI factory" with less work for the user.

## Goals

- Every `git push` that Claude runs is reviewed first.
- `high` findings stop the push. Claude decides about `medium` and `low`.

## Non-goals

- Reviewing the user's own pushes (CI does it).
- Merge rights for Claude: a separate design.

## Approaches

- **A. Claude Code `PreToolUse` hook (chosen):** runs only when Claude pushes, ships to all repos with the `dev-kit` plugin.
- **B. `pre-push` in the shared lefthook:** also slows down every push of the user and needs a new hooks tag in each repo.
- **C. A rule in `CLAUDE.md`:** nothing guarantees it.

## Design

- Hook on `git push` in Bash and PowerShell. In `claude-kit` itself it is set in `.claude/settings.json`.
- A script runs `claude -p` in a new session, with read-only tools, the same `docs/review-rules.md` and the same output schema as CI, on the commits that are not on GitHub yet.
- A `high` finding is checked by a second run that tries to disprove it. If it stands, the hook exits with code 2 and Claude gets the list.
- `medium` and `low`: the first push of a commit is stopped with the list. A repeat of the push for the same commit passes, so Claude decides. What Claude does not fix goes into the pull request description.
- The result is cached by commit, so one commit is not reviewed twice.
- After three blocked rounds in a row on a branch, `medium` and `low` pass with the list, so the work does not loop.
- Claude never goes around a `high` block. If it thinks the finding is wrong, it asks the user, who can push.
- If the review cannot run (usage limit, error), the push passes with a warning.
- `CLAUDE.md` of each repo says that Claude pushes branches. `main` and merge stay with the user.

## Limits

A hook is a guard against mistakes, not a security boundary: a command can be written so that the hook does not match it. Protection of `main` stays on GitHub.

## Open for the AI factory design

- The CI review job passes even with `high` findings, so it cannot gate a merge yet.
- Claude must not be able to weaken its own guards (workflows, hooks, settings, review rules) without the user.
- If a merge to `main` deploys something, a merge is a deploy: check cost and rollback.
- Protection against data leaks: secret scan on GitHub, push protection, limits on tools.
- Which merge commands to allow, and the daily report for the user.
- `personal-ai-tutor-infrastructure` is not part of the factory.
