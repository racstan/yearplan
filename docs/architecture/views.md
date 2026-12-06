# Views (the yearplan view)

`src/views/`. One `ItemView` (`yearplan-view`), opened by the ribbon icon or the "Open planner" command. Pure modules have no `obsidian` import (moment injected) and tests in `tests/views-*.test.ts`; the rest is a thin DOM layer. Look and feel: `DESIGN.md` (Obsidian CSS variables only, classes prefixed `.yearplan-` in `styles.css`).

- `calendar.ts`: modes (`year | quarter | month | week | day`), period ranges, titles, stepping, month grids and week days (locale first day), `taskDay` (Scheduled date, else Due date), `tasksByDay`, Year density buckets and `yearModel`, `quarterModel`.
- `time-block.ts` (ported from Day Planner, MIT): Time blocks are `HH:mm - HH:mm` (or a start plus the Effort estimate, default 30 min) at the start of the description, on the Task's `taskDay`. Parse/format, minutes↔pixels, 15-minute snapping, move/resize, overlap placing.
- `line-edit.ts`: guarded line replacement (the line must still equal `originalMarkdown`; CRLF kept), append, the Time block line (range + ⏳ day), the quick-capture line.
- `view-state.ts`: remembered state in `settings.view` (mode, date, rail collapsed, folded sections).
- `task-actions.ts`: open a Task at its line, complete (via `completeTask`), place as a Time block, reschedule, capture into the day's Daily note (`journal.ensureNote`, never opens it over the view).
- `yearplan-view.ts`: the shell. Collapsible rail ("Yearplan" heading, New task, Periods with open counts), top bar (rail toggle, Prev/Today/Next, title, mode switcher, open the period's Periodic note in a new tab), keys ←/→ T N 1–5, re-render on `index.onChange` (debounced).
- Renderers: `render-year.ts` (month cards with density), `render-quarter.ts` (Tasks by week), `render-month.ts` (grid, pills, drop to reschedule), `day-timeline.ts` (Day and Week; pointer drag to move, bottom handle to resize, drop a Task on a column, tap a free slot for a menu), `render-task.ts` (rows, chips, pills, drag data), `quick-capture.ts` (modal with live preview).
- `task-details.ts`: a click or tap on a Task (row, pill, Time block) opens the task details window (status, priority, dates, recurrence, Effort estimate, Reminders, tags, note and heading) with Mark done, Add reminder and Open note; Ctrl/Cmd+click opens the note at the line. A dragged Time block moves and does not open it.
- `reminder-menu.ts`: the Task's Reminder menu (bell button on rows, right-click or long press on rows, pills and Time blocks): offers from `reminders/quick-reminders.ts`, a custom spec, removing one.
- No Goal UI: `[goal:: ]` is still parsed, but the view shows no goals (removed 2026-12-06 at the Developer's request).
