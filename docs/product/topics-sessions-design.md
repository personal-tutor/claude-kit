# Topics, sessions and memory: design

**Status:** approved 2026-12-27.
**Extends:** [main design](ai-tutor-design.md).

## Why

The main design has topics, subtopics and a chat for each subtopic. It does not say how several conversations in one topic share what was learned. This document does.

## Goals

- Study one topic over many conversations without starting from zero each time.
- Find an old conversation by what was learned in it.
- Move to a related or a new subject without copying context by hand.

## Non-goals

- Replaying full chat history in every new conversation.
- Changing the topic structure on the agent's own, without confirmation.

## Constraints

The $5 a month limit from the main design. Memory must stay small, so that a question does not get more expensive as a topic grows.

## Approaches

| Approach | For | Against | |
|---|---|---|---|
| One chat per subtopic (main design) | simplest | nothing is shared between chats, long chats get expensive | |
| Every session reads the history of the topic | nothing is lost | cost grows with every conversation | |
| **Short memory notes plus search in old sessions** | cost stays flat, memory is visible and editable | a note can miss a detail | chosen |

## Concepts

- **Topic:** a container for sources, the plan, study notes, cards, mistakes, topic memory and sessions.
- **Session:** one conversation with the agent. It is not tied to one subtopic. If a subtopic comes up that is not in the plan, the agent offers to add it.
- **Session card:** title, subtopics, tools, weak points. Filled in automatically after a pause, editable, and used by search.
- **Memory:** three levels: about the user, about the topic, and links between topics. It holds short notes. Notes are added automatically and can be viewed, edited and deleted.

```mermaid
flowchart TD
    U[User memory] --> T1[Topic]
    T1 --> S[Sources and plan]
    T1 --> K[Study notes, cards, mistakes]
    T1 --> M[Topic memory]
    T1 --> A[Session]
    A --> C[Session card]
    A -->|branch| B[Child session]
    A -->|notes| M
    B -->|notes| M
    M -.->|topic link| T2[Another topic]
```

## Leaving the current subject

```mermaid
flowchart TD
    Q[Message in a session] --> D{Where did the talk go?}
    D -->|same subtopic| R[Answer in this session]
    D -->|related subtopic| P1[Offer a branch]
    D -->|another subject| P2[Offer a new topic]
    P1 -->|yes| B[New session in the topic with context]
    P1 -->|no| R
    P2 -->|yes| E[Review the context] --> N[New topic: sources and plan]
    P2 -->|no| R
```

- A **branch** gets a short context and a link to its parent session. Small follow-up questions stay in the current session.
- A **new topic** starts from a context that the user can edit. It then goes through the usual approval of sources and plan. A button does the same by hand.
- After a "no", the agent does not ask about the same subject again.

## Behaviour in a session

- By default the agent answers and sometimes asks a short check question. Other modes: answer only, and "Explain it to me".
- Answers come from the topic sources first. If they are not enough, official documentation is used, marked, and offered as a new source. An answer from the model's own knowledge is marked too.
- Quizzes, cards and "Today" are separate screens, not sessions. "Discuss" on a mistake opens a session.

## Topic links

The agent offers a link between topics and the user confirms it. A session reads the short memory of a linked topic, not its conversations.

## Study notes

Each topic has one living document that grows. A one-off document can also be built from chosen sessions.

## Deleting

Deleting a session keeps the study notes, cards and memory that came from it. A topic can be archived (it leaves reviews) or deleted completely after a warning. An archived topic is listed in the archive and can be restored.

## Versions

- **v1.0:** topics, several sessions in a topic, session cards, search, user and topic memory.
- **v1.1:** branches, new topic with context, study notes from chosen sessions, topic links.

v1.0 is built in two steps (see the [main design](ai-tutor-design.md#stages)). Sessions, session cards, search and memory belong to step B.

The v1.0 database schema must allow sessions, branches and links to be added without rework.

## Left to the implementation

How a pause is detected, the size limit of memory notes, how search works, and which model writes the cards and notes.
