# Extras

Four small features, each with its own switch (ADR 0003; all on the General settings tab). They reach the view through `ViewContext` booleans (`naturalDates`, `postpone`, `subtasks`, `dependencies`, `timeTracking`) that `openTaskDetails` also fills (from the reminder notice), so the task details window behaves the same wherever it opens.

- Natural-language dates (`view.quickCapture.naturalDates`, child of Quick capture): `tasks/natural-dates.ts` (pure, chrono-node, MIT) `parseNaturalDates(text, refDate)` → `{ text, scheduled?, due? }`. A phrase after "due" or "by" is the Due date, any other the Scheduled date; times are ignored; "on"/"due"/"by" go with the phrase. `quick-capture.ts` re-parses on every keystroke; the preview and the Scheduled/Due fields follow it unless the user set that field by hand. Off: the modal is exactly as before.
- Postpone (`postpone`): `tasks/postpone.ts` `postponeTask(task, by, today, m)` shifts Start, Scheduled and Due by the same number of days, measured from the placing date (Scheduled, else Due, else Start) or from today when that is past; undated gets Scheduled. `by` is `'1d' | '1w' | 'nextMonday' | {days}`; next Monday is the first Monday after the placing date (or today). UI: a Postpone row in the task details window and a "Postpone" submenu in the row menu of `reminder-menu.ts` (which now serves rows when Reminders or Postpone is on). Line builder `postponeLine` in `views/line-edit.ts`, action `TaskActions.postpone`.
- Subtasks and Blocked-by (`subtasks`, `dependencies`): `tasks/hierarchy.ts` (pure) `childrenOf` (deeper indentation below, same file), `descendantsOf`, `progressOf` (done/total over descendants; cancelled counts as done), `blockersOf` (open Tasks whose 🆔 is in the Task's ⛔), `addBlocker` (gives the blocker a short random id when it has none). Rows get a "2/5" chip and a "Blocked" chip (tooltip lists the blockers); the details window lists both and has "Blocked by…" (`blocker-picker.ts`, a fuzzy picker over other open Tasks; `TaskActions.addBlocker` rewrites both lines).
- Time tracking (`timeTracking`): Task fields `clockStart` (`[clock:: YYYY-MM-DDTHH:mm]`, local time) and `spentMinutes` (`[spent:: 1h30m]`), parsed in `tasks/parse.ts`, written in `tasks/serialize.ts`. `tasks/time-tracking.ts` (pure): `clockIn`, `clockOut` (adds the rounded minutes), `runningMinutes`, `formatRunning`. `TaskActions.clock` clocks out any other running Task first. UI: Clock in / Clock out in the details window, "⏱ 0:42" chip on the running row and a spent chip. `views/time-status.ts` (`plugin.timeStatus`) owns the desktop status bar item "⏱ <task> 0:42" and its 30-second `registerInterval`; both exist only while the switch is on and a Task is clocked in (`applyFeatures()` and the index listener call `sync()`). Command "Clock out of the running task". Spent time is not a Table column yet.

## Batch B: Mini calendar, Year heatmap, Custom periods

Three more switches, all in the Views settings tab (parent `view`). `ViewContext.yearHeatmap` carries the heatmap switch to Year mode; the other two are read in `yearplan-view.ts`.

- Mini calendar (`view.miniCalendar`): `views/mini-calendar.ts` (pure) `miniMonth(month, tasks, today, selected)` → weeks of `{ number (locale week), start, days[{ date, inMonth, isToday, isSelected, count, overdue }] }` from `monthGrid`; counts are open Tasks by `taskDay`; `dotCount` gives 1–3 dots, the dots turn red when a Task is past its Due date. `render-mini-calendar.ts` draws it in a collapsible "Calendar" rail section. ‹ › set `ViewState.miniMonth`; empty follows the date shown, and `goTo` clears it again (so any day, week or mode change snaps back). A day opens Day mode, a week number Week mode.
- Year heatmap (`view.yearHeatmap`): `views/year-heatmap.ts` (pure) `yearHeatmap(tasks, year, firstDow, monthNames)` → 53 week columns × 7 cells (null outside the year), month label columns and the year's total; done Tasks counted by `doneDate`; levels are `densityLevel` (0, 1, 2–3, 4–6, 7+). `render-year-heatmap.ts` draws it above the month cards in Year mode, scrolls sideways on narrow screens (starting around today); a cell's tooltip is "3 done · Mon 7 Dec", a tap opens Day mode.
- Custom periods (`view.customPeriods`): definitions `{ name, start, lengthDays, repeat }` live in `settings.customPeriods` (`normalizeCustomPeriods` drops bad entries and duplicate names; edited under the switch in the Views tab). `views/custom-periods.ts` (pure): `currentPeriod`, `instanceAt`, `stepPeriod`, `tasksInPeriod`, `periodDayGroups`. The rail section "Custom periods" lists each definition's current instance with its open Task count; a click sets `ViewState.customPeriod = { name, index }` and the main area shows its Tasks by day (`renderTaskGroups`, shared with the task views) under a Previous / Current / Next bar. `goTo` and `openTaskView` clear the selection; a missing definition or a switch that is off falls back to the period mode.

## Batch C: Query blocks, Pinned, Saved filters

All three are in the Task views settings tab: `queryBlocks` (top level), `tasks.pinned` and `tasks.savedFilters` (children of `tasks`). The language is in `src/query/` (pure, tested in `tests/query.test.ts`).

### Query language (`src/query/query.ts`)

`parseQuery(text)` → `{ filters, sort[], groupBy?, limit?, errors[] }`; `runQuery(query, tasks, today, m)` → `TaskViewGroup[]` (one group `all` without `group by`; `[]` when nothing matches). One instruction per line, any case; every filter must hold. A line it cannot read (or with a bad date or priority) goes into `errors` as "Line n: …" and the rest still applies. Phrases follow the obsidian-tasks (MIT) query language, see `NOTICE.md`.

- `# comment` (and blank lines) are skipped
- `not done` / `done` (done includes cancelled)
- `due|scheduled|starts|happens before|after|on <date>`; date is `YYYY-MM-DD`, `today`, `tomorrow` or `yesterday`. `happens` looks at all of start, scheduled and due (any of them matching counts)
- `due|scheduled|starts|happens today|tomorrow|this week|next week|this month` (weeks follow the locale)
- `no due date` / `has due date` (same for `scheduled` and `start`)
- `priority is <name>`, `priority is above <name>`, `priority is below <name>` (highest, high, medium, none, low, lowest; above = more urgent)
- `tag includes #x` / `tag does not include #x` (substring, case ignored)
- `path includes <text>` / `path does not include <text>`
- `description includes <text>`
- `is recurring`
- `sort by due|scheduled|start|priority|description|path` with optional `reverse`; several sorts apply in order, empty dates last; without a sort the index order stays
- `group by due|scheduled|priority|path|tag|status` (a Task with several tags is listed under each; empty group last)
- `limit <n>` (applies after sorting, before grouping)

### Query blocks (`queryBlocks`)

`query/query-block.ts`: a ` ```yearplan ` fenced block in any note renders a live list. Registered once in `onload`; a `MarkdownRenderChild` subscribes to `index.onChange` (150 ms debounce) and unsubscribes on unload. Rows are `renderTaskRow` (checkbox completes via `TaskActions.complete`, click opens task details when that is on), built with `standaloneContext` (task-details.ts: a `ViewContext` outside the view). Errors show at the top in a muted warning box; a count footer ends the block. While the switch is off the block shows "Query blocks are off in Yearplan settings." and holds no index subscription; open blocks register a redraw callback in `plugin.queryBlocks`, which `applyFeatures()` calls, so a switch change shows at once.

### Pinned (`tasks.pinned`)

Task field `pinned` (`[pinned:: true]`, `(pinned:: true)` also read), parsed in `tasks/parse.ts`, written in `tasks/serialize.ts`. `TaskActions.pin(task, on)`. "Pin"/"Unpin" in the details window and the row menu (`ViewContext.pinned`; the menu now also exists when only Pinned is on). The collapsible rail section "Pinned" sits above Tasks and lists open pinned Tasks with a due chip; it is hidden when empty or off.

### Saved filters (`tasks.savedFilters`)

`settings.savedFilters: { name, query }[]` (`query/saved-filters.ts`, `normalizeSavedFilters` drops empty and duplicate names). Edited under the switch in the Task views tab (name, multi-line query, live error text, remove, add). The rail section "Saved filters" lists them with counts; a click sets `ViewState.savedFilter` and the main area shows the result with `renderTaskGroups` under a title/count bar. `goTo`, `openTaskView` and `openCustomPeriod` clear it, and choosing a filter clears the task view and custom period; a missing filter or switch off falls back to the period mode. The Table view's toolbar has "Save as filter" (while the switch is on): `tableQueryText` turns the filter box words into `description includes <word>`, adds `not done` (unless Show done) and the sort; a name is asked in `save-filter-modal.ts`. The language works here even when Query blocks is off.
