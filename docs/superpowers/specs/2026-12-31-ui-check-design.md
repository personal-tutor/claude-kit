# UI check in the WSL sandbox: design

## Intent

A ticket session in WSL cannot see the screens that it builds, so the user checks layout, focus and keyboard by hand. The session should check them itself, without a weaker boundary. Fills a gap of the [factory](2026-12-30-ai-factory-design.md).

## Goals

- The session takes screenshots at a phone and a desktop width, looks at them and compares them with the Figma screen.
- Keyboard and focus behavior are tests that stay in the repo.
- In WSL, everything that runs code of the worktree stays in the sandbox.

## Non-goals

- Pixel comparison with stored images: rendering differs between Windows, WSL and CI.
- Browser tests in CI. They can be added later.
- A check on a real Android phone. The user still does it.

## Approaches

| | Good | Bad |
|---|---|---|
| A. `@playwright/test` in the frontend | All in the sandbox, `session.mjs` stays, checks stay as tests | No free clicking: a new state needs a test |
| B. Playwright MCP inside `sandbox-runtime` | Free clicking | A second sandbox to set up, `session.mjs` changes, a mistake there opens the boundary |
| C. Screenshots in CI | Nothing to install in WSL | Slow, the token needs Actions access, one more domain |

Chosen: A.

## Checked on 2026-12-31

A spike in WSL: in a sandboxed command, a local server and headless Chromium started, the Tab key moved the focus, and the session read the screenshot. No sandbox setting changed. Not checked yet: the same with `pnpm dev:mock` in a worktree.

Each sandboxed command has its own `localhost`, so the tests start the dev server themselves.

## Design

Frontend:

- `@playwright/test`, with an exact version, because the installed browser must match it.
- `playwright.config.ts`: `webServer` runs `pnpm dev:mock` on its own port, not the one of `pnpm dev`, with `--strictPort` and `reuseExistingServer: false`, so the tests never check another running server; two projects, desktop and phone, both Chromium. `reporter: 'list'`: the HTML reporter opens a report server after a failure and waits, and a session that nobody watches would hang.
- `e2e/`: a first test of the existing screens (screenshots, keyboard, focus).
- `pnpm test:e2e`. The tests call `page.screenshot` with `path: testInfo.outputPath(...)`, so a passing run saves them too and the two projects do not overwrite each other. Screenshots go to `test-results/`, which git ignores.
- Vitest, ESLint and TypeScript settings so that `e2e/` is checked by the right tool.
- `CODE_CONVENTIONS.md`: a change of a screen has an e2e test, and the author looks at its screenshots and compares them with the Figma screen, when the ticket has one. The Playwright version does not change without asking. When the browser is missing, the session stops with `question`.
- `CLAUDE.md`: `pnpm test:e2e` is in the list of checks, so the user's own sessions run it too, not only the factory.
- `README.md`: the new command, and how to install the browser on Windows.

claude-kit, after the frontend change is merged:

- `factory.json`: add `pnpm test:e2e` to the frontend checks.
- `factory-wsl.md`: install the browser, and replace "UI checks do not work here yet".
- Factory design: remove the UI gap from "Sessions", "Stage 1 results" and "Still to do". [#43](https://github.com/personal-tutor/claude-kit/pull/43) adds those lines.

The user, outside the sandbox, from the home folder. A command in the sandbox cannot write there, so `npx` cannot pick up a package that a session put in the way:

    cd ~
    sudo env "PATH=$PATH" npx -y playwright@<version> install-deps chromium
    npx -y playwright@<version> install --only-shell chromium

Run both commands again when the version changes. In WSL, never run Playwright by hand from a worktree.

On Windows there is no sandbox. The user's sessions and a factory run (stage 0) already run the code of the worktree there in all checks, and `pnpm test:e2e` is one more. This is accepted. All of them need the browser on Windows: `npx -y playwright@<version> install --only-shell chromium` from the home folder. The frontend `README.md` has this step.

`session.mjs`, the managed settings and the list of domains do not change.

## Risks

- Chromium runs without its own sandbox (the Playwright default). The WSL sandbox is around it, and it opens only the app of the worktree.
- On Windows, the tests and Chromium run without a sandbox, like the other checks.
- Linux rendering differs a little from Windows and Android.
- A model can miss small visual faults in a screenshot.
- A new Playwright version needs a new browser, and a sandboxed session cannot install it. A session does not change the version without asking. When the browser is missing, it stops with `question` and does not spend its tries. `CODE_CONVENTIONS.md` of the frontend says both.
- CI does not run these tests. A change made without the checks can break them, and the next ticket finds it.
