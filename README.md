# claude-kit

Shared Claude Code skills and MCP config.

## What is inside

- `skills/writing-tickets`: how to write GitHub issues.
- `.mcp.json`: GitHub MCP server.

## Before you start

- Set the `GITHUB_PAT` environment variable. Without it `/mcp` shows `github` as failed.
- This repo is private, so git needs access to it: `gh auth login`, then `gh auth setup-git` (or any other git credential helper).

## Connect a repo

Once per repo:

    claude plugin marketplace add personal-tutor/claude-kit --scope project

Once per clone (the skill is missing until you do this):

    claude plugin install dev-kit@dev-kit --scope project

Then add to the repo's `CLAUDE.md`: the GitHub organization, the language for GitHub text and where the shared docs are.

## Update

    claude plugin marketplace update dev-kit
    claude plugin update dev-kit@dev-kit --scope project

Or turn on auto-update for this marketplace in `/plugin`.

The repo is `claude-kit`, but the plugin is `dev-kit`: the `claude-` prefix is reserved for Anthropic.
