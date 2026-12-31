# claude-kit

Shared Claude Code skills and MCP config.

## What is inside

- `skills/writing-tickets`: how to write GitHub issues.
- `skills/code-conventions`: general code rules for all project repos.
- `skills/factory`: the AI factory, which turns ready tickets into pull requests. Start reading at its `SKILL.md`; `factory.json` is its config.
- `docs/product/`: shared product docs for all repos (main design, topics and sessions).
- `docs/claude-setup.md`: which Claude Code tools the project uses and how to set up a new computer.
- `skills/grill-me`, `skills/grilling`: questions a plan before work starts. From [mattpocock/skills](https://github.com/mattpocock/skills) at `688f28b`, MIT license.
- `lefthook/`: shared git hooks (secret scan and basic checks). Setup: `docs/claude-setup.md`.
- `.mcp.json`: GitHub MCP server and Context7 (current library docs, no key needed).

## AI review of pull requests

Claude (model `opus`, effort `high`) reviews every pull request and writes one summary comment and inline comments. The check is red when there is a `high` finding. To block the merge until it passes, import `github/rulesets/claude-review.json` in the repo (Settings, Rules, Rulesets). Set its enforcement status to Disabled to turn it off. The review is skipped for drafts, forks and Dependabot, and a skipped check counts as passed. A pull request runs its own workflow files, so check a change in `.github/workflows/` by hand.

- `.github/workflows/claude-review.yml`: the shared workflow. Each repo calls it from `.github/workflows/review.yml`.
- `docs/review-rules.md`: what the review looks for.
- `scripts/review/`: posts the result (`post.mjs`), turns the check red on a `high` finding (`gate.mjs`) and shows why a run failed (`error.mjs`). Tests: `node --test "scripts/review/**/*.test.mjs"`.
- Secret `CLAUDE_CODE_OAUTH_TOKEN` (organization): create it with `claude setup-token`.
- To switch the review off in all repos, set the organization variable `AI_REVIEW` to `off`.
- Draft pull requests, forks and Dependabot are skipped.

To release a change of the workflow, the rules or the script:

1. In the same pull request, set the `kit_ref` default to the new `review-vN`.
2. After the merge, create the tag `review-vN` on `main`.
3. Change the tag in the `review.yml` of each repo.

## Review before push

When Claude runs `git push`, a hook (`scripts/review/push/`) reviews the commits that are not on GitHub yet, in a new read-only session (model `sonnet`, effort `medium`) with the same `docs/review-rules.md`.

- `high`: blocked. A second session first tries to disprove the finding.
- `medium` and `low`: the first push is stopped with the list. Pushing the same commit again passes. After three blocked rounds in a row on a branch they pass.
- A push to `main`, a force push, a delete and a tag push are blocked. The GitHub ruleset also refuses a direct push to `main`. If the review cannot run, the push passes with a warning.
- It does not run for your own pushes, and it is not a security boundary.

Repos get it from the `dev-kit` plugin (`hooks/hooks.json`): update the plugin. This repo sets it in `.claude/settings.json`.

## Before you start

- Set the `GITHUB_PAT` environment variable. Without it `/mcp` shows `github` as failed.

## Work on the skills here

This repo does not install its own plugin. To use the skills from your local files, link them into `.claude/skills/` (PowerShell, in the repo root):

    New-Item -ItemType Directory -Force .claude\skills
    Get-ChildItem skills -Directory | Where-Object { -not (Test-Path ".claude\skills\$($_.Name)") } | ForEach-Object {
      New-Item -ItemType Junction -Path ".claude\skills\$($_.Name)" -Target $_.FullName
    }

Then start a new session. Run it once per clone, and again after you add a skill. Git ignores `.claude/skills/`.

## Run the factory

Link the skills first (see above). Then, in the root of `claude-kit`:

    claude --permission-mode auto

(if the session says that Git Bash was not found, start it from PowerShell), and type `/factory dry-run` to see the next ticket, or `/factory` to run. The backend and frontend repos must be next to this folder, with the `dev-kit` plugin installed and `lefthook install` run.

To run without you nearby, with the sandbox and Remote Control, see [factory in WSL2](docs/factory-wsl.md). The factory does not take tickets of `claude-kit`.

## Connect a repo

The commands below need the Claude Code CLI. If `claude` is not found (the VS Code extension does not add it to PATH), type `/plugins` in the extension instead: add `personal-tutor/claude-kit` on the Marketplaces tab, then install `dev-kit` with "Install for this project".

Once per machine, and once for each new project repo (it writes `.claude/settings.json`):

    claude plugin marketplace add personal-tutor/claude-kit --scope project

Once per clone (the skill is missing until you do this):

    claude plugin install dev-kit@dev-kit --scope project

Then add to the repo's `CLAUDE.md`: the GitHub organization, the language for GitHub text and where the shared docs are.

## Update

    claude plugin marketplace update dev-kit
    claude plugin update dev-kit@dev-kit --scope project

Or turn on auto-update for this marketplace in `/plugin`.

The repo is `claude-kit`, but the plugin is `dev-kit`: the `claude-` prefix is reserved for Anthropic.

## Project repos

| Repository | What it holds |
|---|---|
| [backend](https://github.com/personal-tutor/personal-ai-tutor-backend) | API and AI service |
| [frontend](https://github.com/personal-tutor/personal-ai-tutor-frontend) | Web app |
| [infrastructure](https://github.com/personal-tutor/personal-ai-tutor-infrastructure) | Cloud setup |
| claude-kit (this one) | Shared Claude Code skills, settings and product docs |

## License

[Apache-2.0](LICENSE), except the skills that have their own `LICENSE` file.
