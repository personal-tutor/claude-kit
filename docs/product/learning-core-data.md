# Learning core: data model

**Status:** agreed 2026-12-27 for exercises and attempts.
**Extends:** [user flows](learning-core-design.md).

Field names show what is stored. Database types and indexes are chosen with the schema.

```mermaid
erDiagram
    TOPIC ||--o{ SOURCE : uses
    TOPIC ||--o{ SECTION : "plan"
    SECTION ||--|{ SUBTOPIC : contains
    SUBTOPIC ||--o{ EXERCISE : has
    TOPIC ||--o{ SESSION : "chat"
    SUBTOPIC |o--o{ SESSION : "started from"
    SESSION ||--o{ MESSAGE : contains
    SOURCE |o--o{ MESSAGE : "cited in"
    EXERCISE |o--o{ MESSAGE : "discussed in"
    EXERCISE ||--o{ ATTEMPT : "shown in"

    TOPIC {
        uuid id
        string name
        string status "generating, draft, approved, archived"
        string generation_step "empty when nothing runs"
        string generation_error "empty when nothing failed"
        datetime generation_started_at "empty when nothing runs"
        int plan_version "grows with each change of the plan or its sources"
    }
    SOURCE {
        uuid id
        string kind "official_doc, link, text"
        string url "empty for pasted text"
        boolean approved
    }
    SECTION {
        uuid id
        string title
        int position
    }
    SUBTOPIC {
        uuid id
        string title
        int position
        text summary "empty until generated"
        datetime passed_at "empty until the first finished quiz"
        string generation_step "empty when nothing runs"
        string generation_error "empty when nothing failed"
        datetime generation_started_at "empty when nothing runs"
    }
    SESSION {
        uuid id
        datetime started_at
    }
    MESSAGE {
        uuid id
        string role "user, assistant"
        text content
        uuid source_id "empty for model knowledge"
        text source_fragment "empty for model knowledge"
        boolean is_from_model_knowledge
        uuid exercise_id "empty when no exercise is discussed, or after it was deleted or regenerated"
    }
    EXERCISE {
        uuid id
        string type "recall; later code, diagram, open, case"
        text question
        json payload "depends on the type"
        text explanation
        string doc_url
        json fsrs "current FSRS state, including the due date"
        datetime saved_at "empty if not saved"
        datetime mistake_opened_at "empty if no mistake"
        datetime mistake_closed_at "empty while the mistake is open"
        datetime regenerated_at "empty if never regenerated"
        int version "grows with each edit, regeneration and attempt"
        datetime created_at
        datetime updated_at
    }
    ATTEMPT {
        uuid id
        string shown_as "card, quiz"
        json response "optional: what the user answered"
        boolean is_correct "first try"
        boolean is_hint_used
        string rating "again, hard, good"
        json fsrs_log "snapshot from ts-fsrs"
        datetime created_at
    }
```

`EXERCISE` holds the current state, `ATTEMPT` holds the history. The history is kept, because the state can be rebuilt from it and it is needed to tune FSRS later.

Attempts made before `regenerated_at` belong to the old question. They stay in the history, but do not count for the state of the exercise: an exercise without a later attempt is new and not answered, and a rebuild starts after that time.

## Exercise types

The common fields serve repetition, "Today" and "My mistakes", so a new type does not change them. What depends on the type is in `payload`. Step A has one type, `recall`, with `answer`, `hint` and optional `options` (each with `id`, `text` and `is_correct`). An option keeps its ID when it is edited; a new option, also from a regeneration, gets a new ID.

In step A exactly one option is correct. A later version **must** add questions with several correct options (issue [#81](https://github.com/personal-tutor/personal-ai-tutor-backend/issues/81)).

## How a `recall` exercise is shown

The app chooses. It is a quiz while the exercise is new or has an open mistake, and it has options. Otherwise it is a card.

| Answer | Rating |
|---|---|
| Quiz: correct without a hint | good |
| Quiz: correct after a hint | hard |
| Quiz: wrong | again |
| Card | the user chooses: don't know (again), hard, know (good) |

A wrong first answer in a quiz opens a mistake. Two correct answers without a hint on different days close it.
