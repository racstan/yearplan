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

Table and Board (`kind` 'table' / 'board' on the def; `render-task-view.ts` dispatches by kind; their group is every open Task so the rail count is the open Tasks):
- Table: `table-model.ts` (pure: `tableRows` filters, hides done Tasks unless asked, and sorts with empty cells last; `nextSort` cycles asc → desc → off) and `render-table.ts` (plain `<table>`, sticky header, filter box, Show done, row click = `openTask`). Sort column, direction and Show done are remembered in `settings.view` (`tableSort`, `tableDir`, `tableShowDone`); the filter text is not. Sorting and filtering redraw only the table, not the whole view.
- Board: `board-model.ts` (pure: `boardColumns` by status (To do, In progress, Done = done in the last 14 days; cancelled left out) or by priority (open Tasks, Highest…Lowest, None)) and `render-board.ts` (cards with priority glyph and date chips; "Group by" switch remembered as `boardBy`). Dropping a card on another column calls `TaskActions.setStatus` (symbols ' ', '/'; 'x' goes through `complete`, so done date and recurrence work; leaving Done clears the done date) or `setPriority`; the line builders `statusLine`/`priorityLine` are in `views/line-edit.ts`. Touch screens have no HTML5 drag, so each card has a "Move to…" menu (button and right-click).

To add a view: add the id to `TASK_VIEW_IDS`, an entry in `TASK_VIEWS`, a `tasks.<id>` feature and its settings tab listing.
