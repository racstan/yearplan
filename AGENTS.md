# yearplan

Obsidian plugin: a year-first planner (year → quarter → month → week → day) with tasks, journal (periodic notes), reminders with ntfy, task views and AI planning via Claudian, Oh My Claudian or Copilot. No goals or milestones. TypeScript, esbuild, vitest.

## Rules

- Modular: every feature can be switched on or off in settings; off hides all its UI (rail entry, view mode, command, ribbon icon, menu item, settings section) and stops its background work. New features ship with their switch.

- License is PolyForm Noncommercial 1.0. Port code only from MIT/BSD/ISC/Apache-2.0 projects; put the source repo and its copyright at the top of each ported file and in `NOTICE.md`. Never copy from Operon, Kanban (GPL), Templater (AGPL), Task Genius (FSL) or Daily Notes Editor (no license). See `docs/adr/0001-polyform-noncommercial-license.md`.
- Tasks are Tasks-plugin-format Markdown lines; the vault is the source of truth. See `docs/adr/0002-tasks-plugin-format.md`.
- Use the words in `GLOSSARY.md` in code, UI text and docs.
- Pure logic (parsing, dates, recurrence, reminders) has no `obsidian` import and is unit-tested; Obsidian-facing code stays thin.
- UI uses Obsidian CSS variables only, so it fits every theme. Every sidebar is collapsible and remembers its state.
- Not desktop-only: anything Node/Electron-specific is guarded by `Platform.isDesktopApp`.

## Commands

- `npm run check` (types), `npm run lint`, `npm test`, `npm run build`

## Where things are

- `docs/architecture/overview.md`: modules and how they fit; read before adding a module.
- `docs/adr/`: decisions; `GLOSSARY.md`: domain language.
- `DESIGN.md`: look and feel; colours are Obsidian CSS variables.
