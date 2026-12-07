// Pure: the list task views (Today, Upcoming, Inbox, In progress, Flagged, Tags, Review, Completed) as functions from
// Tasks to groups. No obsidian import; dates are 'YYYY-MM-DD' strings. Written for Yearplan (not copied from any
// other plugin). Later views (Table, Board, Roadmap, ...) add an entry to `TASK_VIEWS`.
import { addDays, diffDays } from '../tasks/dates';
import { isDone, isOpen, type Priority, type Task } from '../tasks/task';
import type { FeatureId } from '../features';
import { openHabitTasks } from './habits-model';
import { roadmapBar } from './roadmap-model';

export const TASK_VIEW_IDS = ['today', 'upcoming', 'inbox', 'inProgress', 'flagged', 'tags', 'review', 'completed', 'table', 'board', 'roadmap', 'habits', 'events'] as const;
export type TaskViewId = (typeof TASK_VIEW_IDS)[number];

/** How a view draws: foldable groups of rows, a table, or a board. */
export type TaskViewKind = 'list' | 'table' | 'board' | 'roadmap' | 'habits' | 'events';

export interface TaskViewDef {
	id: TaskViewId;
	kind: TaskViewKind;
	name: string;
	/** Obsidian (Lucide) icon name. */
	icon: string;
	/** The switch that shows or hides this view. */
	featureId: FeatureId;
	/** What the main area says when the view has no Tasks. */
	empty: string;
}

/** In rail order. */
export const TASK_VIEWS: readonly TaskViewDef[] = [
	{ id: 'today', kind: 'list', name: 'Today', icon: 'sun', featureId: 'tasks.today', empty: 'Nothing due today' },
	{ id: 'upcoming', kind: 'list', name: 'Upcoming', icon: 'calendar-clock', featureId: 'tasks.upcoming', empty: 'Nothing coming up' },
	{ id: 'inbox', kind: 'list', name: 'Inbox', icon: 'inbox', featureId: 'tasks.inbox', empty: 'Every task has a date' },
	{ id: 'inProgress', kind: 'list', name: 'In progress', icon: 'loader', featureId: 'tasks.inProgress', empty: 'No task is in progress' },
	{ id: 'flagged', kind: 'list', name: 'Flagged', icon: 'flag', featureId: 'tasks.flagged', empty: 'No high-priority tasks' },
	{ id: 'tags', kind: 'list', name: 'Tags', icon: 'tag', featureId: 'tasks.tags', empty: 'No open task has a tag' },
	{ id: 'review', kind: 'list', name: 'Review', icon: 'eye', featureId: 'tasks.review', empty: 'Nothing needs attention' },
	{ id: 'completed', kind: 'list', name: 'Completed', icon: 'check-circle', featureId: 'tasks.completed', empty: 'Nothing completed in the last 30 days' },
	{ id: 'table', kind: 'table', name: 'Table', icon: 'table', featureId: 'tasks.table', empty: 'No tasks' },
	{ id: 'board', kind: 'board', name: 'Board', icon: 'kanban', featureId: 'tasks.board', empty: 'No tasks' },
	{ id: 'roadmap', kind: 'roadmap', name: 'Roadmap', icon: 'gantt-chart', featureId: 'tasks.roadmap', empty: 'No open task has a start, scheduled or due date' },
	{ id: 'habits', kind: 'habits', name: 'Habits', icon: 'repeat', featureId: 'tasks.habits', empty: 'No recurring tasks' },
	{ id: 'events', kind: 'events', name: 'Events', icon: 'calendar-days', featureId: 'tasks.events', empty: 'No events' },
];

export function isTaskViewId(v: unknown): v is TaskViewId {
	return typeof v === 'string' && (TASK_VIEW_IDS as readonly string[]).includes(v);
}

export function taskViewDef(id: TaskViewId): TaskViewDef {
	return TASK_VIEWS.find((v) => v.id === id) as TaskViewDef;
}

export interface TaskViewOptions {
	/** Upcoming looks this many days past today. */
	upcomingDays: number;
	/** Review: a start date or a created date older than this many days is stalled or long undated. */
	stallDays: number;
	/** Events looks this many days past today. */
	eventsDays: number;
}

export const DEFAULT_TASK_VIEW_OPTIONS: TaskViewOptions = { upcomingDays: 14, stallDays: 14, eventsDays: 14 };

export function defaultTaskViewOptions(): TaskViewOptions {
	return { ...DEFAULT_TASK_VIEW_OPTIONS };
}

/** Days Completed looks back. */
export const COMPLETED_DAYS = 30;

export interface TaskViewGroup {
	/** Stable within the view (used to remember a folded group). */
	key: string;
	label: string;
	/** 'YYYY-MM-DD' when the group is a day (the renderer formats it). */
	date?: string;
	tasks: Task[];
}

const PRIORITY_RANK: Record<Priority, number> = { highest: 0, high: 1, medium: 2, none: 3, low: 4, lowest: 5 };

/** The date that places a Task: scheduled, else due, else start. */
export function placingDate(t: Task): string | null {
	return t.scheduledDate ?? t.dueDate ?? t.startDate;
}

function hasNoDate(t: Task): boolean {
	return !t.scheduledDate && !t.dueDate && !t.startDate;
}

/** Priority (highest first), then date (earliest first, undated last), then description. */
export function compareTasks(a: Task, b: Task): number {
	const p = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
	if (p !== 0) return p;
	const da = placingDate(a);
	const db = placingDate(b);
	if (da !== db) {
		if (da === null) return 1;
		if (db === null) return -1;
		return da < db ? -1 : 1;
	}
	return a.description.localeCompare(b.description);
}

function group(key: string, label: string, tasks: Task[], date?: string): TaskViewGroup {
	return { key, label, ...(date ? { date } : {}), tasks: [...tasks].sort(compareTasks) };
}

/** Groups by day, days ascending (or descending), each group sorted. */
function byDay(tasks: Task[], dateOf: (t: Task) => string, newestFirst = false): TaskViewGroup[] {
	const days = new Map<string, Task[]>();
	for (const t of tasks) {
		const d = dateOf(t);
		const list = days.get(d);
		if (list) list.push(t);
		else days.set(d, [t]);
	}
	const keys = [...days.keys()].sort();
	if (newestFirst) keys.reverse();
	return keys.map((d) => group(d, d, days.get(d) ?? [], d));
}

/** Overdue: due before today. */
function isOverdue(t: Task, today: string): boolean {
	return t.dueDate !== null && t.dueDate < today;
}

/** Planned before today but not overdue: scheduled before today, or only a start date before today. */
function isEarlier(t: Task, today: string): boolean {
	if (isOverdue(t, today)) return false;
	if (t.scheduledDate) return t.scheduledDate < today;
	return t.dueDate === null && t.startDate !== null && t.startDate < today;
}

function nonEmpty(groups: TaskViewGroup[]): TaskViewGroup[] {
	return groups.filter((g) => g.tasks.length > 0);
}

/** The groups of view `id` for `tasks` on `today`; empty groups are left out. */
export function taskViewGroups(id: TaskViewId, tasks: Task[], today: string, opts: Partial<TaskViewOptions> = {}): TaskViewGroup[] {
	const o = { ...DEFAULT_TASK_VIEW_OPTIONS, ...opts };
	const open = tasks.filter(isOpen);
	switch (id) {
		case 'today': {
			const overdue = open.filter((t) => isOverdue(t, today));
			const earlier = open.filter((t) => isEarlier(t, today));
			const todays = open.filter(
				(t) => !isOverdue(t, today) && !isEarlier(t, today) && (t.scheduledDate === today || t.dueDate === today || t.startDate === today),
			);
			return nonEmpty([group('overdue', 'Overdue', overdue), group('earlier', 'Earlier', earlier), group('today', 'Today', todays, today)]);
		}
		case 'upcoming': {
			const last = addDays(today, o.upcomingDays);
			const first = addDays(today, 1);
			const dated = open.filter((t) => {
				const d = placingDate(t);
				return d !== null && d >= first && d <= last;
			});
			return byDay(dated, (t) => placingDate(t) as string);
		}
		case 'inbox':
			return nonEmpty([group('inbox', 'Inbox', open.filter(hasNoDate))]);
		case 'inProgress':
			return nonEmpty([group('inProgress', 'In progress', open.filter((t) => t.status.type === 'IN_PROGRESS'))]);
		case 'flagged':
			return nonEmpty([group('flagged', 'Flagged', open.filter((t) => t.priority === 'highest' || t.priority === 'high'))]);
		case 'tags': {
			const tags = new Map<string, Task[]>();
			for (const t of open) {
				for (const tag of new Set(t.tags)) {
					const list = tags.get(tag);
					if (list) list.push(t);
					else tags.set(tag, [t]);
				}
			}
			return [...tags.keys()].sort((a, b) => a.localeCompare(b)).map((tag) => group(tag, tag, tags.get(tag) ?? []));
		}
		case 'review': {
			const overdue: Task[] = [];
			const stalled: Task[] = [];
			const undated: Task[] = [];
			for (const t of open) {
				if (t.dueDate !== null && t.dueDate < today) overdue.push(t);
				else if (
					t.startDate !== null &&
					diffDays(t.startDate, today) > o.stallDays &&
					!(t.scheduledDate !== null && t.scheduledDate > today) &&
					!(t.dueDate !== null && t.dueDate >= today)
				)
					stalled.push(t);
				else if (hasNoDate(t) && t.createdDate !== null && diffDays(t.createdDate, today) > o.stallDays) undated.push(t);
			}
			return nonEmpty([group('overdue', 'Overdue', overdue), group('stalled', 'Stalled', stalled), group('undated', 'Long undated', undated)]);
		}
		case 'table':
		case 'board':
			// One group of every open Task, so the rail count is the open Tasks; the table and board draw it themselves.
			return nonEmpty([group(id, id === 'table' ? 'Table' : 'Board', open)]);
		case 'roadmap':
			// Open Tasks that have a bar; the roadmap draws and groups them itself.
			return nonEmpty([group('roadmap', 'Roadmap', open.filter((t) => roadmapBar(t) !== null))]);
		case 'habits':
			// One open occurrence per habit; the habits view draws the history itself.
			return nonEmpty([group('habits', 'Habits', openHabitTasks(tasks))]);
		case 'events':
			// Calendar events are not Tasks; the Events view and the rail count read them from the calendar hub.
			return [];
		case 'completed': {
			const first = addDays(today, -COMPLETED_DAYS);
			const doneOn = (t: Task): string | null => (t.status.type === 'DONE' ? t.doneDate : t.cancelledDate);
			const recent = tasks.filter((t) => {
				if (!isDone(t)) return false;
				const d = doneOn(t);
				return d !== null && d >= first && d <= today;
			});
			return byDay(recent, (t) => doneOn(t) as string, true);
		}
	}
}

/** Open Tasks in the view (a Task under several tags counts once). */
export function taskViewCount(id: TaskViewId, tasks: Task[], today: string, opts: Partial<TaskViewOptions> = {}): number {
	const seen = new Set<Task>();
	for (const g of taskViewGroups(id, tasks, today, opts)) for (const t of g.tasks) seen.add(t);
	return seen.size;
}

/** Saved task-view options over the defaults; numbers are kept only when whole and 1–365. */
export function normalizeTaskViewOptions(saved: unknown): TaskViewOptions {
	const s = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<keyof TaskViewOptions, unknown>>;
	const pick = (v: unknown, d: number) => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 365 ? v : d);
	return { upcomingDays: pick(s.upcomingDays, DEFAULT_TASK_VIEW_OPTIONS.upcomingDays), stallDays: pick(s.stallDays, DEFAULT_TASK_VIEW_OPTIONS.stallDays),
		eventsDays: pick(s.eventsDays, DEFAULT_TASK_VIEW_OPTIONS.eventsDays),
	};
}
