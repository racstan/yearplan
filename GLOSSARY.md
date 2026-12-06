# yearplan

A planner inside Obsidian centred on the current year: long-term goals broken down into the day-to-day tasks and journal notes that move them forward, with an AI that can plan and change them.

## Planning

**Year**:
The calendar year the planner centres on (the current year unless the user picks another). Everything else is placed in or against it.
_Avoid_: Plan year, annual plan

**Goal**:
An outcome the user wants by the end of a Year, written in the Yearly note.
_Avoid_: Objective, OKR, target

**Milestone**:
A dated checkpoint on the way to a Goal, usually within one quarter or month.
_Avoid_: Phase, stage, sub-goal

**Task**:
A single checkbox line (`- [ ] …`) anywhere in the vault that the user can complete. It may belong to a Milestone or Goal.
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
The Periodic note for a Year; it holds the Year's Goals and is the hub the other Periodic notes link up to.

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
