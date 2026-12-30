# Local review before push: plan

**Spec:** ../specs/2026-12-29-pre-push-review-design.md

- `scripts/review/push/command.mjs`: finds `git push` in a shell command, its folder and what it pushes.
- `scripts/review/push/decide.mjs`: from findings and the cache to pass or block.
- `scripts/review/push/claude.mjs`: runs `claude -p` in a new read-only session.
- `scripts/review/push/hook.mjs`: the `PreToolUse` entry that joins them.
- `hooks/hooks.json` (plugin) and `.claude/settings.json` (this repo).
- Tests first, with a fake model. One real run on a planted bug.

Added to the design: a push to `main` is blocked, and so is a command that commits and pushes in one line.
