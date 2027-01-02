---
name: writing-tickets
description: Use when creating, detailing, rewriting or splitting a GitHub issue (ticket, task), or when preparing a task to move to Ready on the project board.
---

# Writing tickets

A ticket is ready when its owner can start it a month from now without asking anything.

## Workflow

1. **Read first:** the current issue, the design doc and related docs (paths in the repo's `CLAUDE.md`) and related issues. If `CLAUDE.md` does not give the language or doc paths, ask.
2. **Settle open decisions.** Anything the docs do not answer and that changes the result (behavior, contract, tool) goes to the user as a question, in the user's language. A choice you make yourself is named as a proposal when you show the draft.
3. **Draft** with the structure below and show it to the user.
4. **Publish after approval:** update the issue body, keep its labels. Then it may move to Ready.

Detail only the version being worked on. Later versions stay short until their turn, because early details go stale.

For many tickets at once, draft in small batches (3 to 5) so the user can actually review them.

## Structure

Issue body, in this order. Write in the language `CLAUDE.md` sets for GitHub.

| Section | Content | Include |
|---|---|---|
| **Owner** | `me`, `Claude` or `Ai-session` | always, first line |
| **Problem** | what is missing and why it matters | always |
| **Scope** | what gets built | always |
| **Out of scope** | nearby things left out, with the task that covers them | always |
| **Design** | Figma link, or "not ready yet" and what to do meanwhile | UI tasks |
| **Acceptance criteria** | checklist | always |
| **Proposed tools** | tool, purpose, alternative | the task adds a tool, library or service |
| **Depends on** | blockers as issue links (`#2` or `owner/repo#2`) or `Nothing`, then how to start earlier. Every link here counts as a blocker | always |
| **Docs** | links to design and contracts | always |
| **Learning notes** | what I will learn, where to start (official docs), questions I should be able to answer | `Owner: me` |

Examples: [example-ai.md](example-ai.md) (`Owner: me`), [example-frontend.md](example-frontend.md) (`Owner: Claude`, UI). Their title and first metadata line are the issue title and labels, not part of the body, except **Owner**.

## Owner

- `me`: AI features and anything new to the user that is worth learning.
- `Claude`: routine work that the factory can do alone (skeletons, configs).
- `Ai-session`: Claude does it in a normal session with the user nearby. Use it when the task changes a GitHub workflow, needs something outside the factory sandbox (for example Docker), or needs a decision or an action of the user during the work. The factory does not take it.

The user can change it for any task.

## Acceptance criteria

- Each item can be checked with yes or no.
- Behavior uses **Given / When / Then**: `Given another Google account, when it opens the app, then it gets 403`.
- Cover failure, loading and empty states, not only success.
- Behavior criteria become tests.

## Where a fact lives

If it is still needed after the task is closed (database schema, API contract, review rules), it goes to the shared docs (location in `CLAUDE.md`) and the issue links to it. Otherwise it stays in the issue. Each fact lives in one place.

## Size

More than one or two evenings of work: split into sub-issues.
