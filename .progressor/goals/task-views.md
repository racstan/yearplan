# Task views: Today, Upcoming, Inbox and more

## Tasks

- [x] List task views: logic and rail ^t1
  - summary: Pure filters/grouping for Today, Upcoming, Inbox, In progress, Flagged, Tags, Review and Completed; a Tasks section in the rail, a list renderer, a switch per view and a Task views settings tab.
  - code: `src/task-views/`
  - code: `src/features.ts`
  - code: `src/settings-tabs.ts`
  - code: `src/views/yearplan-view.ts`
  - code: `src/views/view-state.ts`
  - code: `tests/task-views-*.test.ts`
  - code: `src/task-views/task-views.ts`
  - code: `src/task-views/render-task-view.ts`
  - code: `src/settings.ts`
  - code: `src/main.ts`
  - code: `tests/task-views.test.ts`
  - code: `docs/architecture/task-views.md`
  - helper: Sonnet
  - helper branch: t1-task-views-list
  - commits: daef706 b0dae2c
  - branch: main
  - tests: 212 passed; rail, Today, Upcoming, Review and off switch checked in the test vault
  - estimate: 2h
  - time spent: 7m
  - started: 2026-12-07T03:05:17.545Z
  - finished: 2026-12-07T03:12:19.543Z
  - added: 2026-12-07T03:05:12.763Z by AI
  - updated: 2026-12-07T03:12:19.713Z by AI
- [x] Table and Board views ^t2
  - summary: Sortable Table of open Tasks and a Board grouped by status or priority with drag between columns; port from obsidian-projects (Apache-2.0) where it helps.
  - code: `src/task-views/table.ts`
  - code: `src/task-views/board.ts`
  - code: `src/task-views/table-model.ts`
  - code: `src/task-views/render-table.ts`
  - code: `src/task-views/board-model.ts`
  - code: `src/task-views/render-board.ts`
  - code: `src/views/line-edit.ts`
  - code: `src/views/task-actions.ts`
  - code: `tests/board-table.test.ts`
  - helper: Sonnet
  - helper branch: t2-table-board
  - commits: 879653e
  - branch: main
  - tests: 225 passed; Table and Board seen in the vault, card drag To do ↔ In progress rewrote the line
  - estimate: 1h 30m
  - time spent: 6m
  - started: 2026-12-07T03:12:19.545Z
  - finished: 2026-12-07T03:18:13.210Z
  - added: 2026-12-07T03:05:12.763Z by AI
  - updated: 2026-12-07T03:18:13.415Z by AI
- [x] Roadmap and Habits views ^t3
  - summary: Roadmap: start→due bars on frappe-gantt (MIT). Habits: recurring Tasks with a completion heatmap and streaks (heatmap-calendar Apache-2.0 / habit tracker MIT).
  - code: `src/task-views/roadmap.ts`
  - code: `src/task-views/habits.ts`
  - code: `src/task-views/roadmap-model.ts`
  - code: `src/task-views/render-roadmap.ts`
  - code: `src/task-views/habits-model.ts`
  - code: `src/task-views/render-habits.ts`
  - code: `src/frappe-gantt.d.ts`
  - code: `tests/roadmap-habits.test.ts`
  - helper: Sonnet
  - helper branch: t3-roadmap-habits
  - commits: c729172
  - branch: main
  - tests: 242 passed; Roadmap and Habits seen in the vault
  - estimate: 1h 30m
  - time spent: 7m
  - started: 2026-12-07T03:18:13.211Z
  - finished: 2026-12-07T03:25:40.743Z
  - added: 2026-12-07T03:05:12.763Z by AI
  - updated: 2026-12-07T03:25:40.921Z by AI
- [x] Events view from ICS calendars ^t4
  - summary: Read ICS calendar URLs set in settings and list upcoming events; desktop and mobile via requestUrl.
  - code: `src/task-views/events.ts`
  - code: `src/events/ics.ts`
  - code: `src/events/events-model.ts`
  - code: `src/events/calendar-links.ts`
  - code: `src/events/render-events.ts`
  - code: `tests/events-ics.test.ts`
  - code: `tests/events-model.test.ts`
  - helper: Sonnet
  - helper branch: t4-events
  - commits: f9ee403 64ce246
  - branch: main
  - tests: 257 passed; local .ics served on 127.0.0.1 read in the vault: timed, all-day and daily-repeat events, detail window
  - estimate: 1h 30m
  - time spent: 10m
  - started: 2026-12-07T03:25:40.744Z
  - finished: 2026-12-07T03:35:41.142Z
  - added: 2026-12-07T03:05:12.763Z by AI
  - updated: 2026-12-07T03:35:41.336Z by AI
- [x] Test in vault, docs, ship ^t5
  - summary: Install the build in the test vault, screenshot each view, write the architecture page, push and check CI.
  - code: `docs/architecture/task-views.md`
  - code: `NOTICE.md`
  - code: `docs/architecture/overview.md`
  - branch: main
  - tests: check, lint 0 errors, 257 tests, build; CI green on f9ee403; every view screenshot in the vault
  - estimate: 45m
  - started: 2026-12-07T03:35:41.143Z
  - finished: 2026-12-07T03:35:41.143Z
  - added: 2026-12-07T03:05:12.763Z by AI
  - updated: 2026-12-07T03:35:41.523Z by AI

## Notes

- [ ] Developer's reference repos: github.com/obsidian-tasks-group/obsidian-tasks (MIT), github.com/hasanyilmaz/operon (GPL, look only), github.com/ivan-lednev/obsidian-day-planner (MIT). All plugin sources, plus every other permissive repo found, are cloned in C:\Programming\temp\obsidian-repos (reuse/ = copyable, reference-only/ = look only); its README.md lists each license and what to use it for. ^n1
  - added: 2026-12-06T17:13:23.930Z by AI

## Decisions

- Today view groups: Overdue = due before today; Earlier = scheduled before today (or only a past start); Today = dated today. A past start with a future due is in none. ^c1
  - added: 2026-12-07T03:12:19.716Z by AI

## Hand tests

- [ ] Roadmap: drag a bar's end on desktop and on the phone; the Task's start/due dates in the note should follow. ^h1
  - task: ^t3
  - added: 2026-12-07T03:25:40.925Z by AI
- [ ] On the phone, open each Tasks view in the sidebar (Today to Events); each should open and scroll without layout problems. ^h2
  - added: 2026-12-07T03:35:45.550Z by AI
- [ ] On the phone, Board: use a card's … menu to move it to In progress; the task line in the note should change to [/]. ^h3
  - added: 2026-12-07T03:35:45.554Z by AI
- [ ] Add your real Google or Outlook calendar's secret .ics address under Settings → Task views → Events, press Test, then open Events: your next two weeks of events should show at the right times. ^h4
  - added: 2026-12-07T03:35:45.558Z by AI
- [ ] Habits: press Done today on a recurring task; the streak and today's square should update and the next occurrence appear in the note. ^h5
  - added: 2026-12-07T03:35:45.561Z by AI
