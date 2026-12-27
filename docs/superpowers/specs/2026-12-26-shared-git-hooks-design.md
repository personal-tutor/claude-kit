# Shared git hooks

Status: approved.

## Intent

Every project repo gets the same safety checks before a commit. Shared rules live in one place: `claude-kit`.

## Goals

- No secret reaches a commit: `gitleaks` in all repos, `.github` included.
- Basic checks on pre-commit: formatting and type check.
- A shared rule is written once.

## Not now

- CI. Linters, tests and a second `gitleaks` run go there later.
- ESLint and Stylelint setup. It comes with the skeleton tasks, when there is code.

## Approaches

1. **Lefthook with a shared config in `claude-kit`.** One binary for any language, shared rules through `remotes`. Each repo must update `ref` to get changes. **Chosen.**
2. Husky and lint-staged. Familiar for JavaScript, but `infrastructure` has no Node.js and shared rules would be copied.
3. `pre-commit` framework. Good for Python and Terraform, but adds Python to JavaScript repos.

## Design

- `claude-kit/lefthook/common.yml`: `gitleaks git --pre-commit --staged --redact`. Used by all repos.
- `claude-kit/lefthook/typescript.yml`: Prettier and `tsc --noEmit`. Used by frontend and backend.
- `claude-kit/lefthook/python.yml`: `ruff format`. Used by backend (`ai-service/`).
- `claude-kit/lefthook/terraform.yml`: `terraform fmt` and `terraform validate`. Used by infrastructure.
- Each repo has a small `lefthook.yml` that lists the files it needs, pinned to a tag such as `hooks-v1`.
- A check runs only when matching files are staged, so repos without code are not blocked.
- Each project `lefthook.yml` also repeats the `gitleaks` job and `assert_lefthook_installed`. If the remote cannot be fetched, secrets are still checked. This is the one rule written more than once.
- `.github` uses `common.yml` only.
- `claude-kit` uses `common.yml` from its own folder.
- Each clone needs `lefthook install` once. `lefthook` and `gitleaks` are installed on the computer. The setup steps go to `docs/claude-setup.md`.

## Order

1. `claude-kit`: shared files. The user merges, then creates and pushes the tag.
2. The three project repos and `.github`: `lefthook.yml`, one branch and pull request each.
3. Test in each repo: a commit with a fake secret must fail.

## Left to the plan

- Exact job settings, install commands and how tool versions are pinned.
