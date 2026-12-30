# claude-kit

Shared Claude Code setup for all project repos. Start here when something must be added to every project.

Shared product docs are in `docs/product/`: the [main design](docs/product/ai-tutor-design.md) and the docs next to it. Other repos link to them and do not copy them.

## Project repos

GitHub organization: `personal-tutor`. Local clones sit next to this folder.

| Repo | What it holds | Stack |
|---|---|---|
| `claude-kit` | Shared skills, MCP config, Claude docs (plugin `dev-kit`), product docs | Markdown, JSON |
| `personal-ai-tutor-backend` | GraphQL API and AI service (`ai-service/`) | Nest.js, Python, LangGraph |
| `personal-ai-tutor-frontend` | Web app (PWA) | React, Vite, TypeScript |
| `personal-ai-tutor-infrastructure` | Cloud setup | Terraform, Google Cloud, Docker |
| `.github` | Organization files (`SECURITY.md`, PR template) | Markdown |

## Adding something to every project

- Check each repo in the table. Read its `CLAUDE.md` and `CODE_CONVENTIONS.md` first.
- Agree with the user before adding a tool, skill, hook, MCP server, plugin or integration.
- Work on a branch in each repo and merge through a pull request. Claude may push branches. The user merges and pushes tags, and only the user touches `main` (a GitHub ruleset refuses a direct push).
- A hook reviews every push by Claude (`hooks/hooks.json`). Do not go around a block.
- All repos are public: no secrets, tokens or personal notes.
- Everything stored in GitHub is in simple English.
- Shared permission rules live in `settings/permissions.json`. Edit them there, then run `node settings/sync.mjs`. `--check` only reports differences.
- When a repo is added or removed, update the table and the lists in `settings/sync.mjs`, `scripts/pull-all.sh` and `scripts/open-all-repos.sh`.
- For GitHub (pull requests, issues, project board, repo files) use the GitHub MCP tools, not `gh` commands. Use `gh` only when MCP has no tool for the job, and say why. Use `git` for local work and push.
- Write the PR description with the template: https://github.com/personal-tutor/.github/blob/main/PULL_REQUEST_TEMPLATE.md
