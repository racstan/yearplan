# Task views

`src/task-views/`. The list views of the Tasks section in the yearplan view's sidebar. Switches: `tasks` (parent, child of `view`) and one per view `tasks.<id>`; their tab is "Task views" in settings, with the options next to the switches (`settings.taskViews`: `upcomingDays`, default 14; `stallDays`, default 14).

- `task-views.ts` (pure, tests in `tests/task-views.test.ts`): `TASK_VIEWS` (id, name, icon, `featureId`, empty text; rail order), `TaskViewId`, `taskViewGroups(id, tasks, today, opts)` → `{ key, label, date?, tasks }[]` (empty groups left out), `taskViewCount`, option defaults and `normalizeTaskViewOptions`. Within a group Tasks sort by priority (highest first), then placing date (scheduled, else due, else start), then description.
- `render-task-view.ts`: foldable group headings (fold key `tv:<view>:<group>` in `settings.view.folded`) and `renderTaskRow` rows; empty state via `renderEmpty`.
- State: `ViewState.taskView` (null = show the Period mode). Clicking a Period row, a mode in the top bar, or a mode key clears it. A saved view that is switched off (or `tasks` off) falls back to the Period mode. The top bar of a task view has the rail toggle, the title and the open count; no Prev/Next or mode switcher.
- Commands "Open task view: <name>" are hidden while their switch is off (`checkCallback`).

Rules chosen per view:
- Today: "Overdue" (due before today), "Earlier" (scheduled before today, or only a start date before today), then "Today" (scheduled, due or start today). A past start with a future due date is in none of them.
- Upcoming: placing date from tomorrow to today + `upcomingDays`, one group per day.
- Review: Overdue (due before today), Stalled (start more than `stallDays` ago, no future scheduled date and not due today or later), Long undated (no dates, created more than `stallDays` ago). A Task is in the first group that fits.
- Completed: done date (cancelled date for cancelled Tasks) within the last 30 days, newest day first.
- Tags: a Task under several tags is listed under each and counted once.

To add a view (Table, Board, ...): add the id to `TASK_VIEW_IDS`, an entry in `TASK_VIEWS`, a `tasks.<id>` feature and its settings tab listing.
