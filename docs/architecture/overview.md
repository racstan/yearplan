# Architecture overview

```
src/
  main.ts            Plugin entry: wires settings, index, views, commands.
  settings.ts        Settings shape, defaults, settings tab; `isEnabled(settings, id)`.
  features.ts        Pure: the feature switches (tree of ids, all on by default; off hides it). Shown on the settings Features page; `plugin.applyFeatures()` applies a change live. Add new ids here. See ADR 0003.
  tasks/             Pure: Task model, parse/serialize (Tasks emoji + Dataview formats), dates, priority,
                     recurrence. Ported from obsidian-tasks (MIT). No `obsidian` import.
  index/             TaskIndex: scans the vault, keeps tasks per file, updates on vault events,
                     answers queries (by date range, status, goal, file). Thin Obsidian adapter + pure core.
  journal/           Periodic notes: daily…yearly, templates, carry-over. See journal.md.
  views/             The yearplan view: Year / Quarter / Month / Week / Day timeline, task details. See views.md.
  task-views/        List task views (Today, Upcoming, Inbox, ...) as pure groups plus their renderer. See task-views.md.
  events/            Events task view: .ics parsing (pure, from AI Scheduler), calendar links kept on the device, grouping, renderer. See task-views.md.
  reminders/         Reminder scheduling (pure), ntfy client and queue, delivery by notice, desktop and ntfy, settings section. See reminders.md.
  query/             Pure query language (parse, run, group) for Query blocks and Saved filters, plus the code block adapter. See extras.md.
  (extras)           Natural-language dates, Postpone, Subtasks / Blocked-by, Time tracking: `tasks/` pure modules plus view hooks. See extras.md.
  ai/                Plan with AI: Backend adapters (from AI Scheduler), Change sets, the Approval window. See ai.md.
tests/               vitest unit tests for the pure modules.
```

## Data flow

Vault Markdown → `TaskIndex` (parse each file with `tasks/`) → views, reminders and AI read from the index → edits go back to the Markdown line through `tasks/` serialization (never a separate store).

## Task line format

Tasks emoji format, plus Dataview inline fields for what Tasks lacks:

```
- [ ] Draft Q2 roadmap ⏫ 🛫 2026-04-01 ⏳ 2026-04-06 📅 2026-04-10 🔁 every month [estimate:: 3h] [remind:: due-1d] [remind:: 2026-04-08 09:00] [goal:: Ship v1]
```

- `[estimate:: 90m | 3h | 1h30m]` Effort estimate.
- `[remind:: <spec>]` repeatable. Fixed: `YYYY-MM-DD HH:mm`. Relative: `<due|scheduled|start>-<n><m|h|d|w>` optionally `@HH:mm`, e.g. `due-1d@09:00`.
- `[goal:: <name or [[link]]>]` a goal label. Parsed and kept on the line, but no view shows it.
