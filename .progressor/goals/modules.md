# Modules: every feature can be turned on or off

## Tasks

- [x] Register all features and wire them ^t1
  - summary: Add view, view modes, Periods rail, quick capture, task details, journal and each period, carry-over and copy mode, Templater and both ribbon icons to FEATURES; gate every UI piece and apply changes live (views re-render, ribbon icons added or removed, commands hidden, view falls back to the next enabled mode).
  - code: `src/features.ts`
  - code: `src/main.ts`
  - code: `src/views/yearplan-view.ts`
  - code: `src/journal/journal.ts`
  - code: `src/journal/carry-over-block.ts`
  - code: `src/views/task-details.ts`
  - code: `src/settings.ts`
  - helper: Sonnet
  - helper branch: t1-feature-switches
  - commits: 623e641 ba87668 d3bb630
  - branch: main
  - tests: 191 passed
  - estimate: 1h 30m
  - time spent: 8m
  - started: 2026-12-07T02:13:41.550Z
  - finished: 2026-12-07T02:22:09.752Z
  - added: 2026-12-07T02:13:06.174Z by AI
  - updated: 2026-12-07T02:22:09.933Z by AI
- [x] Features page in settings ^t2
  - summary: One switch per feature grouped by area; children indented and greyed when the parent is off; changes apply live.
  - code: `src/settings.ts`
  - code: `src/features-tab.ts`
  - code: `styles.css`
  - helper: Sonnet
  - helper branch: t1-feature-switches
  - commits: 3794994 623e641
  - branch: main
  - estimate: 45m
  - time spent: 8m
  - started: 2026-12-07T02:13:41.552Z
  - finished: 2026-12-07T02:22:09.752Z
  - added: 2026-12-07T02:13:06.174Z by AI
  - updated: 2026-12-07T02:22:10.101Z by AI
- [x] ADR, overview line and unit tests ^t3
  - summary: Short ADR for the registry, one overview line, tests for the registry, fallback mode and migration.
  - code: `docs/adr/0003-feature-switches.md`
  - code: `docs/architecture/overview.md`
  - code: `tests/features.test.ts`
  - helper: Sonnet
  - helper branch: t1-feature-switches
  - commits: d3bb630
  - branch: main
  - estimate: 30m
  - time spent: 8m
  - started: 2026-12-07T02:13:41.552Z
  - finished: 2026-12-07T02:22:09.753Z
  - added: 2026-12-07T02:13:06.174Z by AI
  - updated: 2026-12-07T02:22:10.269Z by AI
- [x] Check in Obsidian and ship ^t4
  - summary: Checked live in a test Obsidian: view modes, quick capture, ribbon icons, journal periods and the whole view turn off and on without reload; fixed child indent on the Features page.
  - code: `styles.css`
  - branch: main
  - tests: 191 passed, CI green
  - estimate: 45m
  - finished: 2026-12-07T02:22:09.753Z
  - added: 2026-12-07T02:13:06.174Z by AI
  - updated: 2026-12-07T02:22:10.382Z by AI

## Hand tests

- [ ] In Yearplan settings, open Features and turn off Month: Month disappears from the sidebar and the segment bar at once, and the view moves to Week if you were on Month. ^h1
  - added: 2026-12-07T02:22:31.600Z by AI
- [ ] Turn off Journal on the Features page: its child switches grey out, the Journal settings section disappears, and the daily-note ribbon icon and the Open … note commands are gone. Turn it back on and they return without a reload. ^h2
  - added: 2026-12-07T02:22:31.604Z by AI
