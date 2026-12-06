# Journal (Periodic notes)

`src/journal/`. Pure modules (no `obsidian` import, moment injected, tests in `tests/journal-*.test.ts`) and a thin adapter.

- `period.ts`: `Period` (day, week, month, quarter, year), start/previous/next, parent periods, default formats. Weeks follow the locale (`gggg-[W]ww`); a week's parent month is the month of its start.
- `note-path.ts`: note path from (date, folder, format), formats with `/` make subfolders; strict parse of a date back from a path. Adapted from obsidian-daily-notes-interface (MIT).
- `config.ts`, `journal-settings.ts`: per period `{ enabled, folder, format, templatePath }`. Precedence per field: yearplan setting, else Periodic Notes plugin, else core Daily Notes (day only), else default. The Yearly note is always enabled (the hub the other Periodic notes link up to).
- `template.ts`: `renderTemplate` (`{{date}}`, `{{title}}`, `{{time}}`, `{{yesterday}}`, `{{tomorrow}}`, `{{monday:FMT}}`…, links `{{up}} {{prev}} {{next}} {{year}}`) and the built-in template per period. `templater.ts` runs Templater's `overwrite_file_commands` on a new note when Templater is installed (never bundled).
- `carry-over.ts`: `carryOverTasks` picks unfinished Tasks in earlier Daily notes (within `lookbackDays`) plus those scheduled or due before today, from `plugin.index.store`; `carryOverCopySection` is the optional copy mode (`## Carried over`, never deletes from the old note).
- `journal.ts` (`plugin.journal`): reads the other plugins' settings, creates and opens notes, registers the open/previous/next/parent commands and the ribbon icon. `carry-over-block.ts` renders the `yearplan-carryover` code block (today's Daily note only), ticking a Task rewrites its source line with `tasks/recurrence.completeTask`.
- `moment.ts`: Obsidian's moment typed for the pure modules.

Settings (`src/settings.ts`): per period group in a `<details>` that remembers open/closed (`journal.openSections`), carry-over mode and lookback.
