# claude-kit: shared Claude Code skills and config (design)

Date: 2026-12-26. Status: built. The repo became public later.

## Intent

Stop copying Claude skills and config between repos. Keep one source; each repo only connects to it.

## Goals

- A skill is edited in one place and reaches every repo after a plugin update.
- A new repo is connected with one settings file and one install command.

## Non-goals

- Sharing project docs (design, contracts, backlog). They stay in the project repos.
- A repo template (`.gitignore`, CI, licence).

## Approaches

| Option | Trade-off |
|---|---|
| **A. Plugin repo (chosen)** | One source with git history; needs one install per clone |
| B. `~/.claude/` only | Fastest; one machine, no history |
| C. Template repo or submodule | Template copies drift; submodules are awkward |

## Design

New repo `personal-tutor/claude-kit`, both marketplace and plugin, named `dev-kit` (the `claude-` prefix is reserved):

```
.claude-plugin/marketplace.json   # one plugin, source "./"
.claude-plugin/plugin.json        # no "version": each commit is a new version
skills/writing-tickets/           # moved from the backend repo
.mcp.json                         # GitHub MCP, token from GITHUB_PAT
README.md                         # how to connect a repo
```

Each project repo (backend, frontend, infrastructure) commits `.claude/settings.json` with `extraKnownMarketplaces` and `enabledPlugins`.

- The kit is generic. Organization name, language rules and doc paths move from the skill to each repo's `CLAUDE.md`. The skill examples stay as they are.
- Personal habits (discuss in Ukrainian, agree on new tools first) go to `~/.claude/CLAUDE.md`, because a plugin cannot load a `CLAUDE.md`.
- The backend's `.mcp.json` and local skill are removed only after the plugin versions work.

## Limits (from the Claude Code plugin docs)

- A fresh clone needs `claude plugin install dev-kit@dev-kit --scope project` once.
- Auto-update is off for third-party marketplaces; turn it on in `/plugin`.
- The repo is public, so installing it needs no git credentials.
- Anthropic cloud sessions do not add marketplaces from repo settings, so the kit is not available there this way.

## Done when

- In the frontend repo, `dev-kit:writing-tickets` is listed and `/mcp` shows `github` connected.
- A commit to the kit appears in that repo after an update.

## To verify during the build

`${GITHUB_PAT}` inside a plugin's `.mcp.json`: the docs do not state it explicitly. Fallback: the plugin's sensitive `userConfig`.
