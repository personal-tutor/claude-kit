# claude-kit

Shared Claude Code skills and MCP config.

## What is inside

- `skills/writing-tickets`: how to write GitHub issues.
- `.mcp.json`: GitHub MCP server.

## Before you start

- Set the `GITHUB_PAT` environment variable. Without it `/mcp` shows `github` as failed.
- This repo is private, so git needs access to it: `gh auth login`, then `gh auth setup-git` (or any other git credential helper).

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
