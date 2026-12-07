# Important context

Yearplan is an Obsidian plugin (C:\Programming\yearplan; PUBLIC on GitHub racstan/yearplan since 2026-12-07; CI is GitHub Actions only, `.github/workflows/ci.yml`; push to origin only, Gitea is no longer used for this project). It is a year-first planner (year, quarter, month, week, day) with tasks in Tasks-plugin format, journal (periodic) notes, reminders with ntfy, Task-Genius-style task views, and AI via Claudian, Oh My Claudian or Copilot. No goals or milestones: the Developer removed them.

Modular is the main design principle: every feature can be switched on or off in settings, and off means hidden (see hard rule s1).

License PolyForm Noncommercial 1.0: copy code only from MIT/BSD/ISC/Apache projects, with credit in NOTICE.md and file headers. Plugin sources are cloned in C:\Programming\temp\obsidian-repos: reuse/ is copyable, reference-only/ (Operon, Kanban, Templater, Task Genius, Daily Notes Editor) is for looking only. Its README.md lists licenses and what each is good for. AI Scheduler (C:\Programming\claudian-scheduler, the Developer's own, same license) supplies AI backends and calendar code; pull it first, the local copy is behind.

Design: DESIGN.md in the repo root (from design-md designs/product/yearplan), Obsidian CSS variables only.
