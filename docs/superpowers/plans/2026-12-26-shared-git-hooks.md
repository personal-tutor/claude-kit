# Shared Git Hooks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Run the same secret scan and basic checks before every commit in all four repos.

**Architecture:** Shared Lefthook files live in `claude-kit/lefthook/`. Each project repo has a small `lefthook.yml` that loads them through `remotes`, pinned to a tag.

**Tech Stack:** Lefthook 2.3.3, Gitleaks 8.30.1, winget.

**Spec:** `docs/superpowers/specs/2026-12-26-shared-git-hooks-design.md`

## Global Constraints

- Shared files are pinned by tag: `hooks-v1`. A tag is never moved.
- A check runs only when matching files are staged.
- Prettier only in frontend and backend.
- No CI, ESLint or Stylelint in this plan.
- Everything stored in GitHub is in simple English. All repos are public.
- Work on branch `chore/git-hooks` in each repo. The user pushes, merges and creates the tag.

## Review Focus

1. A tool is not installed: the commit must fail with a clear message, not pass silently.
2. A file path has spaces: the check still gets the right file.
3. A repo has Markdown or JSON but no `package.json`: the commit is not blocked.
4. The remote cannot be fetched and there is no local copy: Lefthook only warns, so `gitleaks` would not run. The setup check must catch this.
5. A file is staged only in part: auto-format must not add the unstaged lines.

---

### Task 1: Install the tools

- [ ] **Step 1:** `winget install --id evilmartians.lefthook --version 2.3.3` and `winget install --id Gitleaks.Gitleaks --version 8.30.1`
- [ ] **Step 2:** In a new shell run `lefthook version` and `gitleaks version`. Expected: `2.3.3` and `8.30.1`.

### Task 2: Shared files in `claude-kit`

**Files:**
- Create: `lefthook/common.yml`, `lefthook/typescript.yml`, `lefthook/python.yml`, `lefthook/terraform.yml`, `lefthook.yml`
- Modify: `docs/claude-setup.md` (new section "Git hooks"), `README.md` (list `lefthook/`)
- Commit also: `CLAUDE.md`, the spec (status: approved), this plan

**Interfaces:**
- Produces: the four file paths above, used in `remotes.configs`; tag `hooks-v1`.

Every file defines `pre-commit.jobs`. Each job has a unique `name`.

| File | Job | `glob` | `run` | Other |
|---|---|---|---|---|
| `common.yml` | `gitleaks` | none | `gitleaks git --pre-commit --staged --redact --verbose` | |
| `typescript.yml` | `prettier` | `*.{ts,tsx,js,jsx,css,scss,graphql}` | `npx --no-install prettier --write {staged_files}` | `stage_fixed: true` |
| `typescript.yml` | `tsc` | `*.{ts,tsx}` | `npx --no-install tsc --noEmit` | |
| `python.yml` | `ruff-format` | `*.py` | `ruff format {staged_files}` | `root: ai-service/`, `stage_fixed: true` |
| `terraform.yml` | `terraform-fmt` | `*.tf` | `terraform fmt {staged_files}` | `stage_fixed: true` |
| `terraform.yml` | `terraform-validate` | `*.tf` | `terraform validate` | |

`lefthook.yml` of `claude-kit` only has `extends: [lefthook/common.yml]`.

- [ ] **Step 1:** `git switch -c chore/git-hooks`
- [ ] **Step 2:** Write the files from the table.
- [ ] **Step 3:** Run `lefthook validate` and `lefthook install`. Expected: no errors.
- [ ] **Step 4: Secret test.** Stage a new file with a fake token built at run time, so it is never stored in a tracked file:

```bash
printf 'token = "ghp_%s"\n' "$(openssl rand -hex 18)" > "leak test.txt"
git add "leak test.txt" && git commit -m test
```

Expected: the commit fails, `gitleaks` reports 1 leak. Then `git restore --staged "leak test.txt"` and delete the file.

- [ ] **Step 5: Other jobs.** In a temporary repo in the scratchpad that `extends` all four files: a commit with only `.md` and `.json` passes; a commit with a `.tf` file while Terraform is not installed fails with "command not found"; a partly staged file keeps its unstaged lines out of the commit.
- [ ] **Step 6:** Update the docs: install commands from Task 1, `lefthook install` once per clone, how to move to a new tag.
- [ ] **Step 7:** Commit: `chore: add shared git hooks`
- [ ] **Step 8 (user):** Push, merge the pull request, then `git tag hooks-v1` on `main` and `git push origin hooks-v1`.

### Task 3: Connect the project repos and `.github`

Starts after `hooks-v1` is on GitHub.

**Files:** Create `lefthook.yml` in each repo. Modify `CLAUDE.md` in each repo (add the `lefthook install` command).

**Interfaces:**
- Consumes: tag `hooks-v1` and the files from Task 2.

Each `lefthook.yml` is one remote: `git_url: https://github.com/personal-tutor/claude-kit`, `ref: hooks-v1`, and these `configs`:

| Repo | `configs` |
|---|---|
| `personal-ai-tutor-backend` | `lefthook/common.yml`, `lefthook/typescript.yml`, `lefthook/python.yml` |
| `personal-ai-tutor-frontend` | `lefthook/common.yml`, `lefthook/typescript.yml` |
| `personal-ai-tutor-infrastructure` | `lefthook/common.yml`, `lefthook/terraform.yml` |
| `.github` | `lefthook/common.yml` |

Each `lefthook.yml` also has `assert_lefthook_installed: true` and the `gitleaks` job copied from `common.yml` (same `name`, so it runs once). Without the copy, a failed fetch leaves no hooks and a secret is committed. `.github` has no `CLAUDE.md`, so only `lefthook.yml` is added there.

For each repo:

- [ ] **Step 1:** Update `main`, then `git switch -c chore/git-hooks`.
- [ ] **Step 2:** Write the files, run `lefthook install` and `lefthook validate`.
- [ ] **Step 3:** Run `lefthook dump`. Expected: the output has the jobs of every listed file, which proves the remote was fetched. The exit code is not enough. Also run the secret test once with a `ref` that does not exist: the commit must still fail.
- [ ] **Step 4:** Run the secret test from Task 2, Step 4. Expected: the commit fails.
- [ ] **Step 5:** Commit: `chore: add git hooks`. The user pushes and merges.
