# Roadmap

## Goals

- [x] [Foundation: skeleton, task format and index](goals/foundation.md) ^foundation
  - outcome: The yearplan plugin builds and loads in Obsidian, reads and writes Tasks-format tasks with yearplan's extra fields, and keeps a live index of every task in the vault, all covered by tests and CI.
  - added: 2026-12-06T15:52:20.643Z by AI
  - updated: 2026-12-07T02:18:08.921Z by AI
- [x] [Journal: periodic notes and carry-over](goals/journal.md) ^journal
  - outcome: yearplan creates and links daily, weekly, monthly, quarterly and yearly notes from templates, honouring existing Daily/Periodic Notes settings, and shows unfinished earlier tasks in today's view.
  - estimate: 8h
  - waits on: foundation
  - added: 2026-12-06T15:52:28.968Z by AI
  - updated: 2026-12-07T02:18:09.017Z by AI
- [/] [Views: year, month, week and day timeline](goals/views.md) ^views
  - outcome: A yearplan view with Year, Quarter, Month, Week and Day (time-block timeline) modes, a goal tree, and a Task-Genius-inspired look built on Obsidian theme variables.
  - estimate: 16h
  - waits on: foundation
  - waiting on: hand tests
  - added: 2026-12-06T15:52:29.011Z by AI
  - updated: 2026-12-06T16:50:18.167Z by AI
- [/] [Reminders and ntfy](goals/reminders.md) ^reminders
  - outcome: Fixed and relative reminders, effort-based lead time, overdue escalation and an upcoming digest, delivered in Obsidian, as desktop notices and via ntfy (queued server-side up to 3 days ahead).
  - estimate: 10h
  - waits on: foundation
  - waiting on: hand tests
  - added: 2026-12-06T15:52:29.055Z by AI
  - updated: 2026-12-07T02:10:35.329Z by AI
- [/] [Modules: every feature can be turned on or off](goals/modules.md) ^modules
  - outcome: A Features page in settings lists every Yearplan feature grouped by area with an on/off switch; turning one off hides all of its UI (rail entries, view modes, commands, ribbon icons, menu items, settings sections) and stops its background work, live without a restart; existing views, journal, carry-over, quick capture, task details and reminders are retrofitted onto one shared feature registry.
  - estimate: 4h
  - waits on: reminders
  - waiting on: hand tests
  - added: 2026-12-06T17:14:10.349Z by AI
  - updated: 2026-12-07T02:22:31.665Z by AI
- [/] [Task views: Today, Upcoming, Inbox and more](goals/task-views.md) ^task-views
  - outcome: The Yearplan rail gains, each as a switchable module built on plugin.index: Today, Upcoming (next 1-4 weeks by day), Inbox (open tasks with no dates), In progress ([/] tasks), Flagged (highest/high priority), Tags, Review (overdue, stalled and long-undated tasks), Table, Board, Roadmap, Habits and Events. Reuse rather than build the hard ones: Table and Board from obsidian-projects (Apache-2.0) with @tanstack/table-core and virtual-core (MIT); Roadmap on frappe-gantt (MIT); Habits from heatmap-calendar-obsidian (Apache-2.0) and duoani habit tracker (MIT); Events from AI Scheduler's calendar code plus obsidian-full-calendar and Day Planner ICS (MIT). Sources in C:\Programming\temp\obsidian-repos\reuse. No Task Genius code. Projects, Matrix and Forecast left out.
  - estimate: 14h
  - waits on: views
  - waits on: modules
  - waiting on: hand tests
  - added: 2026-12-06T17:05:43.242Z by AI
  - updated: 2026-12-07T03:35:45.622Z by AI
- [/] [Extras from other plugins](goals/extras.md) ^extras
  - outcome: Each as its own switchable module: natural-language dates in capture ("next fri", chrono-node), task query blocks in notes (```yearplan due today```, after Tasks), postpone/snooze buttons, subtasks with parent progress and blocked-by dependencies, time tracking with clock in/out (after Day Planner), a sidebar mini calendar with week numbers and activity dots (after Calendar), custom periods such as sprints (after Journals), a year heatmap of completed tasks (after Heatmap Calendar), a pinned tasks dock and saved filters (ideas only from Operon/Task Genius).
  - estimate: 12h
  - waits on: modules
  - waiting on: hand tests
  - added: 2026-12-06T17:14:10.383Z by AI
  - updated: 2026-12-07T04:06:49.179Z by AI
- [/] [AI: plan and change tasks via Claudian, Oh My Claudian, Copilot](goals/ai.md) ^ai
  - outcome: The AI can create, move, reschedule and delete tasks and journal entries through proposed change sets the user approves (approval on by default), using AI Scheduler's backend adapters.
  - estimate: 12h
  - waits on: foundation
  - waits on: views
  - waiting on: hand tests
  - added: 2026-12-06T15:52:29.093Z by AI
  - updated: 2026-12-07T04:18:27.818Z by AI

## Standing Instructions

- Yearplan is modular: every feature (each view, each rail entry, journal, carry-over, reminders and each delivery channel, ntfy, AI, task details window, quick capture and every future feature) can be turned on or off in settings. Off means fully hidden (no rail entry, command, ribbon icon, menu item or background work); on means shown. New features ship with their toggle. ^s1
  - hard: yes
