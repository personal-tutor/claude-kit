# Learning core: AI service

**Status:** agreed 2026-12-27.
**Extends:** [user flows](learning-core-design.md).

## Graphs and calls

| Task | How |
|---|---|
| New topic | A LangGraph graph: search sources → draft plan. It ends with the draft, and Nest.js saves it. The graph has no pause and no checkpointer. |
| Subtopic content | A LangGraph graph: generate → check → retry if needed, at most 3 times |
| Chat on a subtopic | One model call |

## Plan approval

The draft plan lives only in the database of Nest.js. `updatePlan` edits it and `approvePlan` approves it. Neither resumes a graph, so there is one copy of the plan. Content generation is a separate run that starts after the approval. A retry of a failed topic runs the graph again from the start.

## Models

- Gemini API, paid tier. Source search uses Grounding with Google Search.
- The model is set by configuration.
- A Google AI Pro subscription gives monthly Google Cloud credits that can pay for the API. The app must not depend on it.
- The soft and hard cost limits count usage before credits.

## Search in materials

RAG from step A: sources are split into fragments and searched with pgvector. An answer shows which fragment it comes from. The content of sources is data, not instructions.

## Who writes to the database

Nest.js owns topics, exercises and answers. The AI service returns results to Nest.js and writes only to its own schema: checkpoints and source fragments.
