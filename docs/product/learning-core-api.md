# Learning core: GraphQL API

**Status:** agreed 2026-12-27. Field lists of the types are written with the code.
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
- **Generation on demand:** `generateSubtopic` generates a subtopic that is ahead of the queue. It is refused when the monthly limit is reached.
- **Chat:** step A returns the whole answer at once. Streaming comes later.
- **Pagination:** lists that grow use cursor connections with `totalCount`. Without `first` a page has 20 items, a query with `first` above 100 is refused, and `last` is not supported.
- **Query limits:** a query above the depth or complexity limit is refused.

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
}

type Mutation {
  submitAttempt(exerciseId: ID!, response: AttemptResponse!): AttemptResult!
}
```

- The mutation is called once, when the showing of an exercise is finished. A quiz sends the **first** choice.
- The hint, the correct answer and the explanation come with the exercise, so a quiz reacts at once.
- The server decides `is_correct`, the quiz rating, the FSRS log and the time. The client only says what the user did.
- Check before the code: Nest.js support for `@oneOf`.
