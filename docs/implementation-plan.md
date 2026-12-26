# claude-kit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> Historical: this plan is done. The repo was private when it was written.

**Goal:** One private repo holds the shared Claude skills and MCP config; the three project repos connect to it.

**Architecture:** `personal-tutor/claude-kit` is both a plugin marketplace and its only plugin. Each project repo enables it in `.claude/settings.json` and keeps its own facts in `CLAUDE.md`.

**Tech Stack:** Claude Code plugins, GitHub.

**Spec:** `design.md`

## Global Constraints

- Everything stored in GitHub is in simple English.
- Marketplace name and plugin name are both `dev-kit` (the `claude-` prefix is reserved); the repo is `claude-kit`, private.
- `plugin.json` and `marketplace.json` have no `version`.
- No token is ever written to a file; only `${GITHUB_PAT}`.
- Paths below are relative to the folder that holds all repos.
- Project repos get a `chore/claude-kit` branch and a PR; the user merges. Commit by path, so unrelated untracked files stay out.

## Review Focus

- `GITHUB_PAT` is not set: `/mcp` shows `github` failed, and the README says to set it.
- Fresh clone: the skill is missing until the install command is run; the README gives the command.
- No git credentials for the private repo: install fails; the README names `gh auth login` and `gh auth setup-git`.
- A repo without `CLAUDE.md` facts: the skill asks for the language and doc paths, it does not guess.
- Backend keeps its own `.mcp.json` next to the plugin: two `github` servers; Task 2 removes it.

---

### Task 1: Create the kit

**Files:**
- Create: `claude-kit/.claude-plugin/marketplace.json`, `claude-kit/.claude-plugin/plugin.json`, `claude-kit/README.md`
- Copy: `personal-ai-tutor-backend/.claude/skills/writing-tickets/` to `claude-kit/skills/writing-tickets/`
- Copy: `personal-ai-tutor-backend/.mcp.json` to `claude-kit/.mcp.json`

**Interfaces:**
- Produces: plugin `dev-kit@dev-kit`, skill `dev-kit:writing-tickets`, MCP server `github`.

- [ ] **Step 1: Write the manifests**

`plugin.json`:
```json
{ "name": "dev-kit", "description": "Shared Claude Code skills and MCP config" }
```
`marketplace.json`:
```json
{
  "name": "dev-kit",
  "owner": { "name": "personal-tutor" },
  "plugins": [{ "name": "dev-kit", "source": "./" }]
}
```

- [ ] **Step 2: Copy the skill and `.mcp.json`**

Check: `grep -c '\${GITHUB_PAT}' claude-kit/.mcp.json` prints `1`.

- [ ] **Step 3: Make `skills/writing-tickets/SKILL.md` generic**

| Now | Becomes |
|---|---|
| "...task) in the personal-tutor organization, or when..." | "...task), or when..." |
| "the design doc (`docs/superpowers/specs/`), related docs in `docs/`" | "the design doc and related docs (paths in the repo's `CLAUDE.md`)" |
| "as a question, in Ukrainian" | "as a question, in the user's language" |
| "Write simple English (the user reads at B1+)." | "Write in the language `CLAUDE.md` sets for GitHub." |
| "it goes to `docs/` in the backend repo" | "it goes to the shared docs (location in `CLAUDE.md`)" |

Add to Workflow step 1: "If `CLAUDE.md` does not give the language or doc paths, ask."

- [ ] **Step 4: Write `README.md`**

Sections: what is inside; set `GITHUB_PAT`; git access (`gh auth login`, `gh auth setup-git`); connect a repo (`claude plugin marketplace add personal-tutor/claude-kit --scope project`, then `claude plugin install dev-kit@dev-kit --scope project`, once per clone); update (`claude plugin marketplace update dev-kit`, `claude plugin update dev-kit@dev-kit --scope project`, or auto-update in `/plugin`).

- [ ] **Step 5: Validate**

Run: `claude plugin validate ./claude-kit`
Expected: validation passed. If `claude` is not on PATH, stop and ask the user how to run it.

- [ ] **Step 6: Create the private repo and push**

Create `personal-tutor/claude-kit` (private, GitHub MCP `create_repository`), then in `claude-kit/`: `git init -b main`, commit "Add shared skills and MCP config", add `origin`, push.

### Task 2: Connect the project repos

**Files:**
- Create: `.claude/settings.json` and `CLAUDE.md` in `personal-ai-tutor-backend`, `-frontend`, `-infrastructure`
- Delete (backend, after Step 3 passes): `.mcp.json`, `.claude/skills/writing-tickets/`

**Interfaces:**
- Consumes: `dev-kit@dev-kit` from Task 1.

- [ ] **Step 1: In each repo, on branch `chore/claude-kit`, run the two connect commands from the README**

Expected `.claude/settings.json` contains:
```json
{
  "extraKnownMarketplaces": {
    "dev-kit": { "source": { "source": "github", "repo": "personal-tutor/claude-kit" } }
  },
  "enabledPlugins": { "dev-kit@dev-kit": true }
}
```

- [ ] **Step 2: Write `CLAUDE.md` in each repo**

```markdown
# personal-ai-tutor: <backend | frontend | infrastructure>

- GitHub organization: `personal-tutor`.
- Everything stored in GitHub is in simple English.
- Shared docs live in `personal-ai-tutor-backend/docs/`; the design doc is in `docs/superpowers/specs/` there. Link to them, do not copy.
- Shared skills come from `personal-tutor/claude-kit`; change them there.
```

- [ ] **Step 3: Verify in the frontend repo**

Open a new session there. Expected: `dev-kit:writing-tickets` is listed; `/mcp` shows the plugin's `github` as connected. If the token is not substituted, replace it with a sensitive `userConfig` value (spec, "To verify") and repeat.

- [ ] **Step 4: Remove the backend duplicates, commit by path, push, open a PR in each repo**

- [ ] **Step 5: Check that an update arrives**

Commit the README wording or any small fix to the kit, run the two update commands in the frontend repo. Expected: the output reports the new commit SHA.

### Task 3: Personal habits

**Files:**
- Create: `~/.claude/CLAUDE.md` (does not exist yet; if it does, append)

- [ ] **Step 1: Write**

```markdown
- Discuss in Ukrainian, keep technical terms in English.
- Ask before adding any tool, skill, hook, MCP server, plugin or integration.
- Explain practically, with simple analogies and real examples.
```

- [ ] **Step 2: Verify**

A new session in any repo answers in Ukrainian.
