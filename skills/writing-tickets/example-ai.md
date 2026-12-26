# Python AI service skeleton with LangGraph

`ai` `v0.1` · backend#3 · **Owner:** me

## Problem

All AI features (topic generation, chat, grading) will live in a separate Python service. It does not exist yet, so nothing AI-related can be built or tested. We need the smallest working version to prove that the service runs, the graph runs, and Nest.js knows how to call it.

## Scope

- `ai-service/` folder in the backend repo
- HTTP server with a health check and one endpoint that runs the graph
- A LangGraph graph with a single node that calls a model through a replaceable interface
- A fake model for local runs and tests
- Description of the request/response contract with Nest.js

## Out of scope

- Real model calls and API keys (see "Model routing and limits")
- RAG, database, state persistence
- Calling the service from Nest.js code
- Docker, CI, deployment and service-to-service auth (separate tasks)

## Acceptance criteria

- [ ] **Given** the service is running, **when** I call `GET /health`, **then** I get `200` and `{"status": "ok"}`
- [ ] **Given** the service is running, **when** I send `{"message": "hi"}` to `POST /v1/echo`, **then** I get `200` with a `reply` produced by the graph
- [ ] **Given** a request without `message`, **when** I send it, **then** I get `422` and the graph does not run
- [ ] **Given** the model raises an error, **when** the graph runs, **then** I get `502` with a short error message and no stack trace
- [ ] Tests run with one command, with no network access and no API key
- [ ] `ai-service/README.md` explains how to run and test the service
- [ ] The contract is written in `docs/contracts/ai-service.md`

## Proposed tools (approve before starting)

| Tool | Purpose |
|---|---|
| `uv` | Python version and dependencies |
| FastAPI | HTTP server and request validation |
| pytest | tests |
| Ruff | linter and formatter |

## Depends on

Nothing. Blocks: docker-compose, CI, model routing.

## Docs

- Design: `docs/superpowers/specs/2026-12-26-ai-tutor-design.md`, sections on the stack and architecture variant B
- Contract (created in this task): `docs/contracts/ai-service.md`

## Learning notes

**What I will learn:** how a LangGraph graph is built (state, node, edge, compile, invoke) and how to test AI code without paying for a model.

**Start here**

1. [LangGraph overview](https://docs.langchain.com/oss/python/langgraph/overview): build the smallest graph in a plain script first
2. Wrap it in FastAPI only after the script works
3. Write the test with the fake model before the node

**Questions I should be able to answer when done**

- What is stored in the graph state, and who changes it?
- Why is the model passed in from outside instead of created inside the node?
- What would a second node with a condition look like?
