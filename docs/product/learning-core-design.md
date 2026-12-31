# Learning core (v1.0, step A): user flows

**Status:** agreed 2026-12-27. See also the [data model](learning-core-data.md), [AI service](learning-core-ai.md), [GraphQL API](learning-core-api.md) and [screens](https://github.com/personal-tutor/personal-ai-tutor-frontend/blob/main/docs/design.md).
**Extends:** [main design](ai-tutor-design.md).

## New topic

1. The user gives a name and, if wanted, materials: links and pasted text. PDF files come in step B.
2. The app searches for official documentation.
3. The app proposes sources and a plan: an ordered list of subtopics, grouped into a few sections.
4. The user ticks or unticks the sources, removes, adds and reorders the items of the plan, then approves. Known subtopics are removed here; the starting test comes in step B.
5. The plan can be edited after approval too. Removing a passed subtopic warns first, because its exercises are deleted with it. If the sources do not cover a new subtopic, the agent looks for more official documentation and the user confirms it before generation.

## Learning a subtopic

1. Content is generated for the current and the next subtopic only. The code must allow the way of running to be replaced (for example with a batch API). A subtopic ahead of the queue is not generated when it is opened: the user starts it with a button, and the queue does not change.
2. The user reads the summary and diagrams, then takes the quiz.
3. After any finished quiz the subtopic is passed, and its exercises enter repetition. A quiz is finished when every exercise of the subtopic has an answer, so it can be finished after a break. The same check runs after an exercise is deleted. A subtopic with no exercises left is not passed by this check: the user can make new exercises with `generateSubtopic`, which keeps the summary.

A simple chat on the subtopic screen answers questions about its material. An answer can be saved to the summary or turned into an exercise. "Discuss" on a mistake or a saved exercise opens the chat with that exercise as context. The messages are saved and stay after a reload. The chat has no memory of other chats and no search; in the data it is already a session, so step B can extend it.

## Exercises and repetition

- An **exercise** is one piece of knowledge with its own FSRS schedule. A flashcard and a quiz are two ways to show it (see the [data model](learning-core-data.md#how-a-recall-exercise-is-shown)).
- Quiz answers are graded by the app. On a flashcard the user chooses: don't know, hard, or know.
- The hint, the explanation and the documentation link are generated together with the question, so repetition needs no AI.
- From any exercise the user can edit, delete or regenerate it, and **save** it to find it later and discuss it with the AI.
- **Edit** changes the question, answer, hint, explanation or options and keeps the schedule and the history. Options are either empty (a card only) or at least two with exactly one correct one; other edits are refused. An edit that removes all options is refused while a mistake is open, because a card has no quiz to close it with.
- **Regenerate** makes a new question: the schedule starts again, an open mistake is closed and the history stays. If it fails, the old exercise stays.

## Mistakes

- A wrong first answer in a quiz is a mistake, even if the second try is correct.
- "Don't know" on a flashcard is not a mistake.
- The rules for hints and closing a mistake are in the main design.

## Today

One main button, "Repeat": up to 10 exercises, overdue and weakest first. A new subtopic is offered separately, below.

## Days and months

One server setting, `APP_TIME_ZONE` (`Europe/Kyiv`), says when a day and a month start: for "Today", progress, "two correct answers on different days" and the monthly limit. The client sends no time zone.

## Cost limits

| Limit | When reached |
|---|---|
| Soft: $5 a month | Generation and chat stop with a clear message. Repetition, quizzes and mistakes keep working. |
| Hard: $7 a month | The whole app stops. This protects against a loop in the code or use by other people. |

The hard limit works from outside the app. Check first whether Google Cloud spend caps cover the services we use; if not, disable billing from a budget notification. Notifications arrive late, so also limit Cloud Run `max-instances` and set API quotas.
