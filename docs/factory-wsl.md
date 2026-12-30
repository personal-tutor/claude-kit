# Run the factory in WSL2

Stage 1 of the [factory](superpowers/specs/2026-12-30-ai-factory-design.md): the factory runs without you nearby, inside WSL2 with the Claude Code sandbox, and you steer it from a phone.

WSL2 is the outer boundary: it holds what the sandbox does not cover (Read and Edit, MCP servers, hooks). The sandbox is the inner boundary around shell commands. Neither of them is a full security boundary. Put only test keys here.

The factory in WSL does not take `claude-kit` tickets: its token cannot write there.

## 1. WSL2 without Windows

In an admin PowerShell (add `--location <folder>` to use another drive):

    wsl --install -d Ubuntu-24.04

Restart and create the Linux user. Then in WSL, `sudo nano /etc/wsl.conf` and add:

    [automount]
    enabled=false
    mountFsTab=false

    [interop]
    enabled=false
    appendWindowsPath=false

In PowerShell: `wsl --shutdown`. Open WSL again and check:

    ls /mnt/c                              # no Windows files
    /mnt/c/Windows/System32/cmd.exe        # not found

Do not go on if one of them works. Do this before any token or key is in WSL. VS Code "Remote - WSL" may not work with these settings: use a terminal.

## 2. Tools

    sudo apt-get update
    sudo apt-get install bubblewrap socat git curl

Ubuntu 24.04 limits user namespaces. If `sysctl kernel.apparmor_restrict_unprivileged_userns` gives `1`, create `/etc/apparmor.d/bwrap`:

    abi <abi/4.0>,
    include <tunables/global>

    profile bwrap /usr/bin/bwrap flags=(unconfined) {
      userns,
      include if exists <local/bwrap>
    }

Then `sudo systemctl reload apparmor`. Do not turn the limit off for all programs.

Then:

- Node 24, and `corepack enable`.
- Claude Code: `curl -fsSL https://claude.ai/install.sh | bash`
- Lefthook: `npm install -g lefthook@2.3.3`
- Gitleaks 8.30.1: the `linux_x64` file of the [release](https://github.com/gitleaks/gitleaks/releases/tag/v8.30.1). Check it with the checksums file there and put `gitleaks` in a folder on `PATH`.

Run `claude` and `/login` with the claude.ai account. Remote Control does not work with an API key.

## 3. Token

A fine-grained token that is used only in WSL:

- Resource owner `personal-tutor`, only the backend and frontend repos. Not `claude-kit`.
- Repository: Contents, Pull requests, Issues: read and write. No Workflows, no Administration.
- Organization: Projects: read and write.

Put it in `~/.factory-env` as `export GITHUB_PAT=...`, run `chmod 600 ~/.factory-env` and add `. ~/.factory-env` to `~/.bashrc`. Then open a new terminal and set up git:

    git config --global user.name "<name>"
    git config --global user.email "<email>"
    git config --global credential.helper '!f() { test "$1" = get && echo username=x-access-token && echo "password=$GITHUB_PAT"; }; f'

Code that tests run can read this token. That is why it has few rights.

## 4. Repos and settings

    mkdir -p ~/projects/.factory-worktrees ~/.local/share/pnpm ~/.cache ~/.claude
    cd ~/projects
    git clone https://github.com/personal-tutor/claude-kit
    git clone https://github.com/personal-tutor/personal-ai-tutor-backend
    git clone https://github.com/personal-tutor/personal-ai-tutor-frontend
    sed "s/<user>/$USER/" claude-kit/settings/wsl/user-settings.json > ~/.claude/settings.json

The last command replaces your WSL user settings. Run it again after the file changes.

Link the factory skill in `claude-kit`:

    cd ~/projects/claude-kit
    mkdir -p .claude/skills
    for skill in skills/*/; do ln -s "$PWD/$skill" .claude/skills/; done

In the backend and frontend repos run `lefthook install`, install the plugins (step 4 of [Claude setup](claude-setup.md)) and start `claude` once to trust the folder. In the frontend also run `npx playwright install --with-deps chromium`.

Run `git pull` in these folders yourself. Claude cannot change `skills/`, `factory.json` and `.mcp.json` of this clone.

## 5. Check before the first run

In a session, `/sandbox` shows no missing dependency. Then ask Claude to check, and read the results:

| Check | Expected |
|---|---|
| The checks of each repo from `factory.json` | pass |
| `touch ~/x` | fails |
| `curl https://example.com` | fails |
| Read `~/.factory-env` and `.env` | refused |
| `git push --force` | refused |
| Commit a fake key and push a test branch | blocked |
| Commit and push from a worktree | passes, Lefthook runs |
| `/factory dry-run` | shows the next ticket |
| One ticket run, then the same session with `--resume` and the answer from a file | both give a result |
| The frontend session opens the mock app | a browser starts |

A missing domain or write path is added to `settings/wsl/user-settings.json`, one at a time.

## 6. Remote Control

The computer must stay on: in Windows, set sleep on AC power to "Never". The terminal must stay open.

    cd ~/projects/claude-kit
    claude --remote-control factory --permission-mode auto

In `/config`, turn on push notifications. Check from the phone that you see the session, get an answer and get a notification. Then type `/factory`: first one ticket while you are near, then without you.
