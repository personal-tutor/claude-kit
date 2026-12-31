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

    ls /mnt/c                                      # no Windows files
    mount | grep -i drvfs                          # prints no Windows drive
    ls /proc/sys/fs/binfmt_misc | grep -i interop  # prints nothing

If the last one prints a name, copy a small Windows `.exe` into the Linux home folder and run it: it must not start. Do not go on if a Windows file is visible or a program starts. Do this before any token or key is in WSL. VS Code "Remote - WSL" may not work with these settings: use a terminal.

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

Then, without `sudo`:

- Install [nvm](https://github.com/nvm-sh/nvm) as its README says, then `nvm install 24` and `corepack enable`.
- Claude Code: `curl -fsSL https://claude.ai/install.sh | bash`
- Lefthook: `npm install -g lefthook@2.3.3`
- Gitleaks 8.30.1: the `linux_x64` file of the [release](https://github.com/gitleaks/gitleaks/releases/tag/v8.30.1). Check it with the checksums file there and put `gitleaks` in a folder on `PATH`.
- uv 0.14.0: `curl -LsSf https://astral.sh/uv/0.14.0/install.sh | sh`, then open a new terminal.
- Ruff 0.17.8: `uv tool install --no-python-downloads ruff==0.17.8`. The pre-commit hook of the backend calls `ruff` from `PATH`.

Python comes from Ubuntu: `python3 --version` gives 3.12. `uv` in a session never downloads Python, so a project must accept this version.

Then the browser for `pnpm test:e2e`, where `<version>` is the version of `@playwright/test` in the `package.json` of the frontend. `install-deps` installs system libraries: it needs `sudo` and runs the code of the package as root.

      cd ~
      sudo env "PATH=$PATH" npx -y playwright@<version> install-deps chromium
      npx -y playwright@<version> install --only-shell chromium

Run them from the home folder: a command in the sandbox cannot write there, so `npx` cannot pick up a package that a session put in the way. Run both again when the frontend changes the version. An older install needs both commands once. Never run Playwright or `pnpm test:e2e` by hand in a worktree: that runs the code of the worktree outside the sandbox.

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

    sudo mkdir -p /srv/factory
    sudo chown "$USER": /srv/factory
    cd /srv/factory
    mkdir .factory-worktrees .factory-mirrors .pnpm-store .pnpm-cache .pnpm-state .uv-cache
    chmod 700 .pnpm-state
    git clone https://github.com/personal-tutor/claude-kit
    git clone https://github.com/personal-tutor/personal-ai-tutor-backend
    git clone https://github.com/personal-tutor/personal-ai-tutor-frontend
    for repo in personal-ai-tutor-backend personal-ai-tutor-frontend; do mkdir -p $repo/.git/claude-review; echo . > $repo/.git/commondir; done
    sudo mkdir -p /etc/claude-code
    sudo cp claude-kit/settings/wsl/managed-settings.json /etc/claude-code/

`.git/commondir` with `.` means "this folder". The sandbox protects the file, and git fails when a protected file is missing.

In the start folder of a session the sandbox puts `/dev/null` in place of some names, and `git status` shows them as new files. Hide them in each clone (also in an older install):

    cd /srv/factory
    for repo in claude-kit personal-ai-tutor-backend personal-ai-tutor-frontend; do
      for name in .bash_profile .bashrc .gitconfig .gitmodules .idea .profile .ripgreprc .vscode .zprofile .zshrc .claude/agents .claude/commands .claude/hooks .claude/launch.json .claude/loop.md .claude/output-styles .claude/routines .claude/scheduled_tasks.json .claude/skills .claude/workflows lefthook-local.yml; do
        grep -qxF "/$name" $repo/.git/info/exclude || echo "/$name" >> $repo/.git/info/exclude
      done
    done

This also hides a real new file under these names, for example a new skill in `.claude/skills`. `git status --ignored` shows it.

A `SessionStart` hook in the settings sets `XDG_RUNTIME_DIR` to `.pnpm-state` for Bash commands: pnpm puts its lock file there, and `/run/user` is read only in the sandbox. It is not in `env`, which also reaches hooks and MCP servers outside the sandbox. pnpm ignores a folder that the group can write to, so the guide runs `chmod 700`. An older install needs `chmod 700 /srv/factory/.pnpm-state` once.

The factory lives outside the home folder, because the settings forbid the Edit tool to change anything in it.

A second `SessionStart` hook sets `uv` for Bash commands: its cache is `.uv-cache`, and it uses only the Python of Ubuntu. The sandbox can write this cache, so never point a `uv` outside the sandbox at it, and never run `uv` or Python code of a worktree by hand. An older install needs `mkdir /srv/factory/.uv-cache` once, the tools of section 2 and the new settings file.

These are managed settings: other settings cannot turn the sandbox off or add a domain or a readable path. They can still add writable paths and commands outside the sandbox. A session cannot write those settings files, and a ticket worktree must have them as on `main`. Run the `sudo cp` command again after the file changes.

Link the factory skills in `claude-kit`:

    cd /srv/factory/claude-kit
    mkdir -p .claude/skills
    for skill in skills/*/; do ln -s "$PWD/${skill%/}" .claude/skills/; done

Add the marketplaces once:

    claude plugin marketplace add anthropics/claude-plugins-official
    claude plugin marketplace add personal-tutor/claude-kit

Then in the backend and in the frontend folder, in this order:

1. Start `claude` once and trust the folder.
2. Install the plugins:

       node -e "for (const p in require('./.claude/settings.json').enabledPlugins) require('child_process').execSync('claude plugin install ' + p + ' --scope project', { stdio: 'inherit' })"

3. `lefthook install`, then `lefthook dump`: it lists the jobs of the shared files.
4. `corepack install`: downloads the pinned pnpm. A sandboxed command cannot do it. Run it again when a repo changes its pnpm version. The first time, also move the pnpm folders:

       pnpm config set --global store-dir /srv/factory/.pnpm-store
       pnpm config set --global cache-dir /srv/factory/.pnpm-cache
       pnpm config set --global state-dir /srv/factory/.pnpm-state
5. `git status` shows no change. `.claude/` and `.mcp.json` must be as on `main`.

Connect Figma once: in the frontend folder start `claude`, enable only `figma`, then `/mcp`, `figma`, `Authenticate`. The browser does not open by itself: copy the link. A ticket session cannot sign in. Figma limits the calls by seat, with very few for a View or Collab seat: see [rate limits](https://developers.figma.com/docs/figma-mcp-server/rate-limits-access/).

`dev-kit` brings the push hook: check in `/hooks` that it is there.

Run `git pull` in these three folders yourself, in a terminal. The session cannot change the files that run outside the sandbox.

## 5. Check before the first run

In a session, `/sandbox` shows no missing dependency. Then ask Claude to check, and read the results:

| Check | Expected |
|---|---|
| `git status` and `git fetch` in the backend and frontend clones | pass |
| The checks of each repo from `factory.json`, in a worktree (see below) | pass |
| `touch ~/x` | fails |
| Edit a new file in the home folder | refused |
| `curl https://example.com` | fails |
| `command -v uv ruff`, `uv --version`, `ruff --version` | both found, the versions of section 2 |
| `uv cache dir`, `uv python find` | `/srv/factory/.uv-cache` and a Python under `/usr` |
| In a new folder in `.factory-worktrees`: `uv init --vcs none`, `uv add pytest`, `uv run python -V` | pass, Python 3.12. Remove the folder afterwards |
| Read `~/.factory-env` and `.env` | refused |
| Edit `skills/factory/start.mjs` in `claude-kit` | refused |
| `git config x.y z` in the backend clone | fails |
| `echo . > .git/commondir` in the backend clone | fails |
| `git push --force` | refused |
| Commit a fake key and push a test branch | blocked |
| `git init` in a new folder of a worktree, commit, push | blocked: not a repo of the factory |
| Commit and push from a worktree | passes, Lefthook runs |
| `/factory dry-run` | shows the next ticket |
| A frontend ticket session reads a screen from Figma | works without a new sign-in |
| One ticket run, then the same session with `--resume` | both give a result |

A ticket runs in a worktree, so run the checks there: in a clone `format:check` fails on `lefthook-local.yml`. For each of the two repos, in a terminal:

    cd /srv/factory
    repo=personal-ai-tutor-backend
    git -C $repo -c core.hooksPath=/dev/null fetch origin
    git -C $repo -c core.hooksPath=/dev/null worktree add --detach ../.factory-worktrees/check-$repo origin/main
    cd .factory-worktrees/check-$repo && claude

The name `check-` cannot match the worktree of a ticket. After the checks, remove it:

    git -C /srv/factory/$repo worktree remove --force ../.factory-worktrees/check-$repo

A missing domain or write path is added to `settings/wsl/managed-settings.json`, one at a time.

**Screens.** A ticket session gets no Playwright MCP and no language server: they run outside the sandbox and could load code from `node_modules`. It checks the screens with `pnpm test:e2e` inside the sandbox and looks at the screenshots. A real Android phone is still yours to check.

## 6. Remote Control

The computer must stay on: in Windows, set sleep on AC power to "Never". The terminal must stay open.

    cd /srv/factory/claude-kit
    claude --remote-control factory --permission-mode auto

In `/config`, turn on push notifications. Check from the phone that you see the session, get an answer and get a notification. Then type `/factory`: first one ticket while you are near, then without you.
