# Foundation: skeleton, task format and index

## Tasks

- [x] Repo, license and domain docs ^t1
  - summary: git init, PolyForm Noncommercial 1.0 license with MIT notices for ported code, glossary of year/goal/milestone/task/reminder/journal terms, ADRs for license and Tasks-format storage.
  - code: `LICENSE`
  - code: `NOTICE.md`
  - code: `GLOSSARY.md`
  - code: `docs/adr/`
  - code: `AGENTS.md`
  - code: `CLAUDE.md`
  - code: `docs/architecture/overview.md`
  - code: `docs/adr/0001-polyform-noncommercial-license.md`
  - code: `docs/adr/0002-tasks-plugin-format.md`
  - uncommitted: yes
  - estimate: 45m
  - time spent: 1m
  - started: 2026-12-06T15:52:33.182Z
  - finished: 2026-12-06T15:53:41.318Z
  - added: 2026-12-06T15:52:20.640Z by AI
  - updated: 2026-12-06T15:53:41.508Z by AI
- [/] Plugin skeleton ^t2
  - summary: Obsidian plugin scaffold modelled on AI Scheduler: esbuild, strict TS, eslint obsidianmd rules, vitest.
  - code: `package.json`
  - code: `manifest.json`
  - code: `esbuild.config.mjs`
  - code: `tsconfig.json`
  - code: `src/main.ts`
  - code: `eslint.config.mjs`
  - code: `vitest.config.ts`
  - estimate: 30m
  - timing since: 2026-12-06T15:53:41.318Z
  - started: 2026-12-06T15:53:41.318Z
  - added: 2026-12-06T15:52:20.640Z by AI
  - updated: 2026-12-06T15:53:41.319Z by AI
- [ ] Task model and parser ^t3
  - summary: Port Tasks' task model and emoji/Dataview serializers (MIT), add yearplan fields: reminders, effort estimate, goal link.
  - code: `src/tasks/`
  - estimate: 3h
  - added: 2026-12-06T15:52:20.640Z by AI
- [ ] Recurrence ^t4
  - summary: Port Tasks' rrule-based recurrence so completing a recurring task writes the next occurrence.
  - code: `src/tasks/recurrence.ts`
  - estimate: 1h
  - added: 2026-12-06T15:52:20.640Z by AI
- [ ] Vault task index ^t5
  - summary: Scan the vault on load, update on modify/rename/delete, expose a query API used by views, reminders and AI.
  - code: `src/index/`
  - estimate: 2h
  - added: 2026-12-06T15:52:20.640Z by AI
- [ ] CI workflow ^t6
  - summary: GitHub Actions: install, lint, typecheck, test, build.
  - code: `.github/workflows/ci.yml`
  - estimate: 20m
  - added: 2026-12-06T15:52:20.640Z by AI

## Decisions

- PolyForm Noncommercial 1.0: only MIT/BSD/ISC/Apache code may be ported; Task Genius is FSL so only its look is used. ^c1
  - added: 2026-12-06T15:53:41.511Z by AI
