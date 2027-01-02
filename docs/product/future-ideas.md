# Ideas for later

Decisions that were postponed on purpose. None of them is planned work. Look at them again when the condition is met.

| Idea | What we do now | Look again when |
|---|---|---|
| Generate content with a batch API (cheaper, but the result can take up to 24 hours) | Generate the current and the next subtopic right away. The code must allow the way of running to be replaced. | Step A is finished, or the AI cost gets close to the limit |
| A second, NoSQL database (for example MongoDB) | PostgreSQL only; data that differs by type is stored as JSON | A real need appears that PostgreSQL does not meet |
| Streaming chat answers (word by word, friendlier) | The whole answer at once | Step A is finished. The user wants this one. |
| Topic plan as a tree with deeper nesting | An ordered list of subtopics, grouped into a few sections | The first versions are in use and a list is not enough for large plans |
| A user profile with settings, for example the time zone | One server setting, `APP_TIME_ZONE` | There is a second setting that the user wants to change in the app |
| A LangGraph checkpointer for the new topic graph, so that a retry does not pay for the source search again | A retry runs the whole graph again | Failed runs after the search happen often, or they cost noticeable money |
| A score out of 100 with clear criteria for open answers and cases, to show progress better. Each exercise has its own criteria, the agent marks each one (met, partly, not met), and the code computes the score from the marks | Feedback and one of three ratings, confirmed by the user | Open answers and cases (stage 2) are in use and three ratings do not show progress well enough |
