# React SPA skeleton (Vite + TypeScript)

`frontend` `v0.1` · frontend#1 · **Owner:** Claude

## Problem

The frontend repo is empty. Before building any screen we need a base that runs, has routing, can talk to the GraphQL API and looks right on both a phone and a desktop. Every later screen is built on top of it.

## Scope

- Vite + React + TypeScript project
- Routing: a home page (placeholder for "Today") and a "not found" page
- App layout: header, content area, navigation
- GraphQL client with types generated from the schema
- A health status block on the home page
- Linter, formatter, test setup

## Out of scope

- Real screens and visual design
- PWA setup (see "Verify PWA together with IAP")
- Authentication (IAP handles it outside the app)
- CI (see "Frontend CI")

## Design

Figma: not ready yet. Use a plain neutral layout with no custom visual style.

## Acceptance criteria

- [ ] **Given** a fresh clone, **when** I run the install and dev commands from the README, **then** the app opens in the browser
- [ ] **Given** the API is available, **when** I open `/`, **then** I see its health status
- [ ] **Given** the request is in progress, **when** I look at the status block, **then** I see a loading state
- [ ] **Given** the API is unavailable, **when** I open `/`, **then** I see an error message with a "Retry" button, and the rest of the page still works
- [ ] **Given** an unknown URL, **when** I open it, **then** I see the "not found" page with a link to home
- [ ] **Given** a 360 px or a 1280 px wide screen, **when** I open the app, **then** there is no horizontal scroll; navigation is at the bottom on the phone and at the side on desktop
- [ ] Component tests cover the success, loading and error states of the status block
- [ ] Lint, type check, tests and build pass

## Proposed tools (approve before starting)

| Tool | Purpose | Alternative |
|---|---|---|
| React Router | routing | TanStack Router |
| urql + GraphQL Code Generator | GraphQL client and types | Apollo Client |
| CSS Modules | styles, until the Figma design exists | Tailwind CSS |
| Vitest + React Testing Library | tests | Jest |
| MSW | fake API in tests and local development | hand-written mocks |
| ESLint + Prettier | lint and format | Biome |

## Depends on

- "Nest.js skeleton with GraphQL" (personal-tutor/personal-ai-tutor-backend#2) for the real health query. Work can start earlier with a fake API.

## Docs

- Design: `claude-kit/docs/product/ai-tutor-design.md`, the stack section
- API contract: the GraphQL schema from the backend
