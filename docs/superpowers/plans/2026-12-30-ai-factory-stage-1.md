# AI Factory Stage 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The factory runs in WSL2 with the Claude Code sandbox, and the user steers it from a phone with Remote Control.

**Architecture:** Two boundaries. The outer one is a WSL2 distro that has no Windows drives and cannot start Windows programs: it holds file tools, MCP servers and hooks, which the sandbox does not cover. The inner one is the Claude Code sandbox around shell commands, with a network allowlist.

**Tech Stack:** WSL2, Ubuntu 24.04, bubblewrap, socat, Node 24, pnpm 12.31.0, Claude Code.

**Spec:** `docs/superpowers/specs/2026-12-30-ai-factory-design.md`

## Global Constraints

- Nothing is installed without the user's agreement. Each install step below lists what it adds.
- Only test keys in WSL2. No secrets in any repo.
- No infrastructure, cloud access or deploys.
- No merge rights in this stage.
- The WSL token does not include `claude-kit`: a public repo is then read-only for it. So the factory does not take `claude-kit` tickets (decided 2026-12-30).
- Settings for WSL2 go to the WSL user settings, not to repo settings: Windows has no sandbox.

## Known limits

- The docs call the sandbox not a security boundary. WSL2 is also not a full one.
- Code run by tests can read `GITHUB_PAT` and can reach GitHub.
- A token that can push can also merge a pull request through the API. Only the deny rules and Claude's instructions stop that. A separate bot account or GitHub App can close this gap before stage 2.
- The computer must stay on, and the terminal with `claude` must stay open.
- The clones are in `/srv/factory`, not in `~/projects` as the tasks below say: one rule then forbids edits in the home folder.
- A ticket session in WSL2 gets no Playwright and no language server, so there are no UI checks there.
- After the review of task 1 the settings became managed settings (`settings/wsl/managed-settings.json`). `docs/factory-wsl.md` has the current commands.
- The docs do not say that Remote Control or `claude -p` with the sandbox work in WSL2. Tasks 4 and 5 check it.

## Review Focus

- The sandbox cannot start: Claude must not run commands without it (task 3).
- A test reads Windows files or starts a Windows program: both fail (task 2).
- A ticket session starts `start.mjs` from a folder with its own `factory.json` or `.mcp.json`: the files of `claude-kit` are used (task 1).
- A git worktree commits and pushes inside the sandbox (task 4).
- The computer goes to sleep during a run: the sleep setting is off before the first run (task 5).

---

### Task 1: Code and docs in `claude-kit` (Claude, on Windows)

**Files:**
- Modify: `skills/factory/start.mjs`, `skills/factory/start.test.mjs`, `skills/factory/SKILL.md`, `skills/factory/config.test.mjs`, `factory.json`, `README.md`
- Create: `settings/wsl/managed-settings.json`, `settings/wsl-settings.test.mjs`, `docs/factory-wsl.md`

**Interfaces:**
- Produces: the settings file that task 3 copies, and the run command `node /home/<user>/projects/claude-kit/skills/factory/start.mjs ticket ...`.

`start.mjs ticket` runs a nested `claude`, so it must run outside the sandbox. A command outside the sandbox must not take its config from the current folder.

- [ ] **Step 1: Write a failing test in `start.test.mjs`**: started with `ticket no-such-repo o/r#1` from a temporary folder whose `factory.json` lists `no-such-repo`, the script fails with `/not in factory.json/`.
- [ ] **Step 2: Run** `node --test skills/factory/start.test.mjs`. Expected: FAIL.
- [ ] **Step 3: In `start.mjs`, set `root` to `resolve(import.meta.dirname, '..', '..')`** for `ticket`.
- [ ] **Step 4: Write `settings/wsl/managed-settings.json`.** `<user>` is replaced in WSL.

```json
{
  "sandbox": {
    "enabled": true,
    "failIfUnavailable": true,
    "autoAllowBashIfSandboxed": true,
    "allowUnsandboxedCommands": false,
    "excludedCommands": ["node /home/<user>/projects/claude-kit/skills/factory/start.mjs ticket *"],
    "filesystem": {
      "allowWrite": [
        "~/.local/share/pnpm",
        "~/.cache",
        "~/projects/.factory-worktrees",
        "~/projects/personal-ai-tutor-backend/.git",
        "~/projects/personal-ai-tutor-frontend/.git"
      ],
      "denyWrite": [
        "~/projects/claude-kit/skills",
        "~/projects/claude-kit/factory.json",
        "~/projects/claude-kit/.mcp.json"
      ]
    },
    "network": {
      "strictAllowlist": true,
      "allowedDomains": ["github.com", "api.github.com", "registry.npmjs.org"]
    }
  },
  "permissions": {
    "deny": ["Read(~/.claude/.credentials.json)", "Read(~/.factory-env)", "Read(~/.ssh/**)"],
    "disableBypassPermissionsMode": "disable"
  }
}
```

- [ ] **Step 5: Test the file** in `settings/wsl-settings.test.mjs`: `failIfUnavailable` is `true`, `allowUnsandboxedCommands` is `false`, `excludedCommands` has one entry that starts with `node /home/`, `denyWrite` has the files that this command loads, and no allowed domain has a wildcard.
- [ ] **Step 6: In `SKILL.md`**, say that in WSL2 `start.mjs ticket` is run with exactly that absolute path.
- [ ] **Step 7: Write `docs/factory-wsl.md`** with the commands of tasks 2 to 5.
- [ ] **Step 7a: Remove `claude-kit` from `repos` in `factory.json`**, test first in `config.test.mjs`. Update `README.md` and `SKILL.md`.
- [ ] **Step 8: Run all checks** of `claude-kit`: `node --test "scripts/review/**/*.test.mjs" "settings/*.test.mjs" "skills/**/*.test.mjs"`. Expected: PASS. Commit on a branch and open a pull request.

### Task 2: WSL2 as the outer boundary (user, with Claude's commands)

Adds: WSL2, Ubuntu 24.04. No token or key yet.

- [ ] **Step 1:** In an admin PowerShell: `wsl --install -d Ubuntu-24.04` (add `--location <folder>` for another drive). Restart, create the Linux user.
- [ ] **Step 2:** In `/etc/wsl.conf` set `[automount] enabled=false`, `mountFsTab=false` and `[interop] enabled=false`, `appendWindowsPath=false`. Then run `wsl --shutdown`.
- [ ] **Step 3: Check** in WSL: `ls /mnt/c` shows no Windows files, and `/mnt/c/Windows/System32/cmd.exe` does not start. Do not go on if one of them works.

VS Code "Remote - WSL" may not work with these settings. Run the factory in a terminal.

### Task 3: Tools and settings (user and Claude)

Adds: `bubblewrap`, `socat`, `git`, `curl`, Node 24, pnpm 12.31.0 (corepack), Lefthook 2.3.3, Gitleaks 8.30.1, Claude Code, the Chromium that Playwright uses, the plugins that the repos enable (`dev-kit` and the others in `.claude/settings.json`).

- [ ] **Step 1:** `sudo apt-get install bubblewrap socat git curl`
- [ ] **Step 2:** Ubuntu 24.04 limits user namespaces. If `sysctl kernel.apparmor_restrict_unprivileged_userns` gives `1`, add the `bwrap` AppArmor profile from the sandbox troubleshooting docs and run `sudo systemctl reload apparmor`. Do not turn the limit off for all programs.
- [ ] **Step 3:** Install Node 24 (agree on the source first), run `corepack enable`.
- [ ] **Step 4:** `curl -fsSL https://claude.ai/install.sh | bash`, then `claude` and `/login` with the claude.ai account. Remote Control does not take API keys.
- [ ] **Step 5:** Create a fine-grained token for WSL only: repos backend and frontend only; Contents, Pull requests, Issues read and write; organization Projects read and write; no Workflows, no Administration. Export it as `GITHUB_PAT` in `~/.factory-env`, read by `~/.bashrc`. Make git use it with a credential helper that reads the variable. Do not use `~/.git-credentials`: a deny rule hides it.
- [ ] **Step 6:** Clone `claude-kit`, backend and frontend side by side into `~/projects`, and make `~/projects/.factory-worktrees`. Install the managed settings as `docs/factory-wsl.md` says.
- [ ] **Step 7: Check** with `/sandbox`: no missing dependency.

### Task 4: Check that the guards and the repos work (Claude in WSL, user reads the result)

- [ ] **Step 1:** Run the checks of each repo from `factory.json`, in a sandboxed session. Expected: PASS. A missing domain or write path is added to the settings file, one at a time, with the user's agreement.
- [ ] **Step 2: Sandbox.** `touch ~/x` fails. `curl https://example.com` fails. Reading `~/.claude/.credentials.json` fails.
- [ ] **Step 3: Deny rules.** Read of `.env` and `git push --force` are refused.
- [ ] **Step 4: Push hook.** In a test branch, commit a fake key and push. Expected: the review blocks it. Then delete the branch.
- [ ] **Step 5: Worktree.** In a worktree, commit and push a test branch. Lefthook runs.
- [ ] **Step 6: Excluded command.** `/factory dry-run` works. Then one `start.mjs ticket` run gets a result, also with `--resume` and the answer from a file: the nested session starts, and its own commands are sandboxed.
- [ ] **Step 7: Playwright.** The frontend session opens the mock app. If it does not find a browser, add `--browser chromium` for WSL.

### Task 5: Remote Control and the first run (user)

- [ ] **Step 1:** In Windows, set sleep on AC power to "Never".
- [ ] **Step 2:** In `~/projects/claude-kit`: `claude --remote-control factory --permission-mode auto`. In `/config`, turn on push notifications.
- [ ] **Step 3: Check from the phone:** the session is visible, a message gets an answer, and a notification arrives.
- [ ] **Step 4:** Run `/factory` with one ticket while nearby. Then run it without the user nearby.
- [ ] **Step 5:** Note in the design what worked and what did not.
