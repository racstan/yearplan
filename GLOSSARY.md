# yearplan

A planner inside Obsidian centred on the current year: the year seen by quarter, month, week and day, with the tasks and journal notes in each, and an AI that can plan and change them.

## Planning

**Year**:
The calendar year the planner centres on (the current year unless the user picks another). Quarters, months, weeks and days are shown inside it.
_Avoid_: Plan year, annual plan

**Task**:
A single checkbox line (`- [ ] …`) anywhere in the vault that the user can complete.
_Avoid_: Todo, item, action

**Due date**:
The date by which a Task must be finished.
_Avoid_: Deadline

**Scheduled date**:
The date the user plans to work on a Task.
_Avoid_: Planned date, do date

**Start date**:
The earliest date a Task can be worked on; before it the Task is hidden from "now" lists.

**Effort estimate**:
How long a Task is expected to take, in hours or minutes of work.
_Avoid_: Duration, size, points

**Time block**:
A Task placed at a time of day on a Day's timeline, with a start and an end.
_Avoid_: Slot, event, appointment

**Recurrence**:
The rule by which a completed Task produces its next occurrence (for example "every week on Monday").

## Reminders

**Reminder**:
A moment at which the user is told about a Task, separate from its dates.
_Avoid_: Alert, alarm, notification

**Fixed reminder**:
A Reminder at a set date and time that does not move when the Task's dates move.

**Relative reminder**:
A Reminder given as an offset from one of the Task's dates (for example one day before the Due date); it moves with that date.

**Lead time**:
A Reminder worked out from the Effort estimate and Due date, telling the user to start early enough to finish.

**Escalation**:
Repeated, increasingly frequent Reminders for a Task that is overdue.

**Upcoming digest**:
A periodic summary of what is due or scheduled in the coming weeks.
_Avoid_: Agenda email, briefing

**Delivery channel**:
Where a Reminder reaches the user: inside Obsidian, as a desktop notice, or through ntfy.

## Journal

**Periodic note**:
A note that stands for one period: a Daily, Weekly, Monthly, Quarterly or Yearly note.
_Avoid_: Journal file, log

**Yearly note**:
The Periodic note for a Year; the other Periodic notes link up to it.

**Journal entry**:
Free writing in a Periodic note, as opposed to its Tasks.
_Avoid_: Log, diary item

**Carry-over**:
Showing a Task left unfinished on an earlier day in today's view, without copying the line.
_Avoid_: Rollover (except for the optional copying mode)

## AI

**Backend**:
The AI plugin yearplan talks to: Claudian, Oh My Claudian or Copilot.
_Avoid_: Provider, model, engine

**Change set**:
A list of creations, edits, moves and deletions the AI proposes in one go.
_Avoid_: Patch, diff, suggestion

**Approval**:
The user accepting or rejecting a Change set before it is applied.

**Task view**:
A list of Tasks in the yearplan view's main area, picked from the Tasks section of the sidebar (Today, Upcoming, Inbox, In progress, Flagged, Tags, Review, Completed). It replaces the Period mode while shown.
_Avoid_: Filter, query, smart list

## Extras

**Postpone**:
Moving a Task to later in one step (+1 day, +1 week, next Monday): its Start, Scheduled and Due dates shift together.
_Avoid_: Snooze, defer, reschedule (that is a drag to another day)

**Subtask**:
A Task indented below another Task in the same note; the parent shows how many of its subtasks are done.
_Avoid_: Child item, sub-item

**Blocker**:
An open Task that another Task waits for (the other Task's ⛔ lists the blocker's 🆔); the waiting Task shows as Blocked.
_Avoid_: Dependency (the feature switch is "Blocked-by"), prerequisite

**Clock in / Clock out**:
Starting and stopping the timer on a Task. Clocking in writes `[clock:: …]` on its line; clocking out adds the elapsed minutes to the Spent time and removes it. One Task is clocked in at a time.
_Avoid_: Start/stop timer, track

**Spent time**:
The total minutes clocked on a Task, kept as `[spent:: 1h30m]` on its line.
_Avoid_: Actual time, logged time

**Mini calendar**:
The small month calendar in the sidebar: week numbers, a dot under days that have open Tasks; a day opens Day mode, a week number Week mode.
_Avoid_: Date picker

**Year heatmap**:
The grid above the month cards in Year mode: one cell per day of the year, shaded by how many Tasks were done that day.
_Avoid_: Contribution graph, activity chart

**Custom period**:
A period you define yourself (for example a two-week "Sprint" starting on a date), numbered from its first instance ("Sprint 23"); it can repeat end to end.
_Avoid_: Sprint (that is one example), iteration, cycle

**Query block**:
A code block marked `yearplan` in any note that shows a live list of Tasks from a few lines of query (filters, sort, group, limit).
_Avoid_: Dataview block, Tasks block

**Pinned**:
A Task marked with `[pinned:: true]`; open pinned Tasks are listed in the Pinned section of the sidebar.
_Avoid_: Starred, favourite

**Saved filter**:
A named query text, kept in the settings and shown in the sidebar with its Task count; same language as a Query block.
_Avoid_: Smart list, saved search
