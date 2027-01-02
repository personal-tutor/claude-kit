# Learning core: GraphQL API

**Status:** agreed 2026-12-27. This doc lists the fields of the subtopic, exercise, chat, progress and usage types; the other field lists are written with the code.
**Extends:** [user flows](learning-core-design.md).

## Operations

| Screen | Queries | Mutations |
|---|---|---|
| Topics | `topics`, `archivedTopics`, `topic(id)` | `createTopic`, `updatePlan`, `approvePlan`, `retryTopicGeneration`, `archiveTopic`, `restoreTopic`, `deleteTopic` |
| Subtopic and chat | `subtopic(id)` | `generateSubtopic`, `askQuestion` (with an optional exercise as context), `saveAnswerToSummary`, `createExerciseFromAnswer` |
| Repetition | `today` | `submitAttempt` |
| Exercise | | `updateExercise`, `deleteExercise`, `regenerateExercise`, `toggleExerciseSaved` |
| Mistakes and saved | `mistakes`, `savedExercises` | |
| Progress | `progress` | |
| Settings | `usage` (spend of this month and the limit) | |

## Decisions

- **Code-first:** the schema is generated from TypeScript classes in Nest.js. The frontend generates its types from the schema.
- **Long generation:** a mutation returns the topic with the status `generating` at once, and the frontend polls. No subscriptions yet.
- **Generation state:** `Topic.generation` has the current step (searching sources, drafting the plan) and an error code (search failed, generation failed, monthly limit reached). It is empty when nothing runs and nothing failed. A failed topic keeps the status `generating` and has an error code: the frontend stops polling then. `retryTopicGeneration` starts a failed one again; it is refused while the monthly limit is reached. A run that takes too long, for example because its instance was stopped, gets the generation failed error, so it can be retried. A result that arrives later from such a run, or from a run that a retry replaced, is ignored.
- **Editing a plan:** `updatePlan` takes the `planVersion` that the client read and the whole plan: the chosen sources, and sections with their subtopics in order. `updatePlan` also works on an approved topic. An existing section or subtopic is sent with its ID, one without an ID is new, and one that is left out is deleted. A section with no subtopics is refused. The warning before a passed subtopic is removed is a check of the client only. Sources are never deleted here: the list has the IDs of the approved ones, and the other sources of the topic only become not approved. In step A the user cannot add a link or text after `createTopic`. A call with an old `planVersion` is refused, so a second tab cannot delete what it has not seen. `approvePlan` takes `planVersion` too, so nobody approves a plan or sources that they have not seen. A new subtopic is saved as not started.
- **Not defined yet:** how the agent looks for more sources for a new subtopic of an approved topic, and how the user confirms them ([user flows](learning-core-design.md#new-topic), step 5). No operation does this now. It is designed with plan editing: do not build it before.
- **Generation on demand:** `generateSubtopic` generates a subtopic that is ahead of the queue. It also makes new exercises for a subtopic that has none left, and keeps its summary with the saved chat answers. A call while a run is going, or for a subtopic that has its content and exercises, is refused, so a double click cannot start two paid runs. It is refused when the monthly limit is reached.
- **Chat:** step A returns the whole answer at once. Streaming comes later.
- **Pagination:** lists that grow use cursor connections with `totalCount`. Without `first` a page has 20 items, a query with `first` above 100 is refused, and `last` is not supported.
- **Query limits:** a query above the depth or complexity limit is refused.

## Subtopic, exercises and chat

- `Subtopic` has `state` (`NOT_STARTED`, `GENERATING`, `READY`, `PASSED` or `FADING`), `summary` (Markdown, empty until generated, diagrams are Mermaid code blocks), `sources` (the approved sources of the topic), `exercises` (a plain list), `messages` (a cursor connection, newest first) and `generation` (the current step and an error code: generation failed or monthly limit reached).
- `Exercise` has the question, answer, hint, explanation, `docUrl`, `options` (ID, text, `isCorrect`; empty for a card only), `shownAs` (`QUIZ` or `CARD`, the server decides, see [the rule](learning-core-data.md#how-a-recall-exercise-is-shown)), `version`, `isSaved`, `isAnswered` (it has an attempt since it was made or last regenerated, so a quiz goes on with the others) and its subtopic with the topic (so "Discuss" can open the chat).
- **Failed subtopic generation:** `generateSubtopic` also starts a failed one again, the current and the next subtopic too. It is refused while the monthly limit is reached. A run that takes too long, and a late result, are handled as for a topic.
- `Message` has the role, content (Markdown), `source` (the source of the topic that the answer comes from), `sourceFragment` (the text used from it) and `isFromModelKnowledge`. With model knowledge the source and the fragment are empty. Messages are saved, so the chat is the same after a reload. In step A a subtopic has one session: `askQuestion` adds to it and `messages` returns it. This is for step A only: in step B the user creates several sessions in a topic ([topics, sessions and memory](topics-sessions-design.md)), so build the storage with sessions that can be many. A question keeps its `exerciseId`, and `Message` returns that exercise. When the exercise is deleted or regenerated, the message stays and returns none. `askQuestion` refuses an exercise of another subtopic.
- `askQuestion(subtopicId, text, exerciseId)`: the text has 1 to 2000 characters, `exerciseId` is optional.
- `today` returns at most 10 exercises and the next subtopic with its topic. The next subtopic is empty when there is none.

## Progress and spend

- `progress` returns the last 7 days, oldest first, each with the date (`YYYY-MM-DD`) and the number of exercises, and three lists of topics: learned, fading and gap. Archived topics are not included.
- `usage` returns `spentUsd`, `limitUsd` and `isLimitReached`.
- The memory states and the number of a day follow the rules below. The contract does not depend on them.

### Memory states

The state of an exercise comes from its open mistake and from its FSRS retrievability (the chance that the user remembers it now). It counts only exercises that are answered.

| Exercise | Rule |
|---|---|
| gap | it has an open mistake |
| fading | no open mistake, and the last rating is `again` or retrievability is below 80% |
| learned | all other answered exercises |

The last rating is needed because retrievability is high right after any review, also after "don't know" on a card, which opens no mistake.

The state of a topic is the `Topic.memoryState` field of the schema, which can be empty. `progress` puts each topic in the list of this state, and a topic with an empty state is in no list. It comes from the shares of the exercise states among the answered exercises:

| `Topic.memoryState` | Rule, the first that matches |
|---|---|
| empty | no answered exercise |
| `GAP` | 20% or more are gap |
| `FADING` | fading and gap together are 20% or more |
| `LEARNED` | all other topics |

A passed subtopic has the state `FADING` when fading and gap together are 20% or more of its answered exercises. Otherwise, also with no answered exercise, it stays `PASSED`.

`Subtopic.state` is the first of these that matches:

1. `GENERATING`: a generation step is running. A failed run is not running, so the next rules apply to it.
2. `FADING` or `PASSED`: the subtopic is passed (`passed_at` is set); the rule above chooses which of the two.
3. `READY`: it has a summary.
4. `NOT_STARTED`: all other subtopics.

### Exercises in a day

The number of a day counts different exercises. An exercise that was shown twice on one day counts once.

## Submitting an answer

```graphql
input AttemptResponse @oneOf {
  quiz: QuizResponse
  card: CardResponse
}

input QuizResponse {
  selectedOptionIds: [ID!]!
  isHintUsed: Boolean!
}

input CardResponse {
  rating: Rating!
}

type AttemptResult {
  isCorrect: Boolean!
  nextDueAt: DateTime!
  isMistakeOpen: Boolean!
  version: Int!
}

type Mutation {
  submitAttempt(exerciseId: ID!, version: Int!, response: AttemptResponse!): AttemptResult!
}
```

- The mutation is called once, when the showing of an exercise is finished. A quiz sends the **first** choice.
- The hint, the correct answer and the explanation come with the exercise, so a quiz reacts at once.
- The server decides `is_correct`, the quiz rating, the FSRS log and the time. The client only says what the user did.
- Nest.js supports `@oneOf` in code-first: `@InputType({ isOneOf: true })`.
- `Exercise.version` grows with each edit, regeneration and saved attempt, so a retry or a second tab cannot save one showing twice. `submitAttempt` sends the version that was shown: an old one, for example from a tab opened before a change, is refused and nothing is saved. An option ID that the exercise does not have is refused too.
- A client that edits an exercise while it is shown keeps the answer and sends it with the new version that `updateExercise` returns. If the edit changed the options, it drops the answer and shows the exercise again.
- `regenerateExercise` and `deleteExercise` take the `version` too, and an old one is refused. `regenerateExercise` waits for the model and returns the new exercise, as the chat does, so no running state is stored. The version is checked again when the result is saved: if the exercise changed during the run, for example by a second regeneration, the result is dropped and the call is refused. While it waits, the client turns off the button and the answers of this exercise, because a saved attempt changes the version too.
- `updateExercise` takes the `version` that the client read (an old one is refused, as in `updatePlan`) and the whole option list: an existing option with its ID, a new one without. An unknown ID is refused.
- A quiz has one correct option in step A. `selectedOptionIds` is a list, because [questions with several correct options](https://github.com/personal-tutor/personal-ai-tutor-backend/issues/81) come later.
