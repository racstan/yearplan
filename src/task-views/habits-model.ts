// Pure: the Habits view's model. A habit is a recurring Task: one per note and description (dates and other fields
// are not part of the description). Its history is the done copies that completing it leaves behind.
// No obsidian import; dates are 'YYYY-MM-DD' strings. Written for Yearplan.
import { addDays, diffDays, parseIsoDate } from '../tasks/dates';
import { nextReferenceDate, referenceDate } from '../tasks/recurrence';
import { recurrenceToText } from '../tasks/recurrence-rule';
import { isOpen, type Task } from '../tasks/task';

export const HEATMAP_WEEKS = 26;
export const HABIT_RECENT_DAYS = 30;

export interface Habit {
	key: string;
	name: string;
	path: string;
	/** 'every week on Monday'. */
	recurrence: string;
	/** The open occurrence (the earliest when several), or null when the series has ended. */
	open: Task | null;
	/** Done copies, oldest done first. */
	history: Task[];
}

export interface HabitStats {
	currentStreak: number;
	bestStreak: number;
	/** Distinct days with a completion in the last 30 days (today included). */
	recent: number;
	/** Completions in all. */
	total: number;
}

export interface HeatmapCell {
	date: string;
	/** Completions that day. */
	count: number;
	/** 0 (none) to 4 (four or more); drives the colour. */
	level: 0 | 1 | 2 | 3 | 4;
	today: boolean;
	future: boolean;
}

function cleanName(t: Task): string {
	return t.description.replace(/\s+/g, ' ').trim();
}

export function habitKey(t: Task): string {
	return `${t.path}\u0000${cleanName(t).toLowerCase()}`;
}

/** Habits: recurring Tasks grouped by note and description; ordered by name, then note. */
export function habitsOf(tasks: Task[]): Habit[] {
	const map = new Map<string, Habit>();
	for (const t of tasks) {
		if (!t.recurrence) continue;
		const key = habitKey(t);
		let h = map.get(key);
		if (!h) {
			h = { key, name: cleanName(t), path: t.path, recurrence: recurrenceToText(t.recurrence), open: null, history: [] };
			map.set(key, h);
		}
		if (isOpen(t)) {
			if (!h.open || (referenceDate(t) ?? '9999') < (referenceDate(h.open) ?? '9999')) {
				h.open = t;
				h.recurrence = recurrenceToText(t.recurrence);
			}
		} else if (t.status.type === 'DONE' && t.doneDate) h.history.push(t);
	}
	const out = [...map.values()].filter((h) => h.open !== null || h.history.length > 0);
	for (const h of out) h.history.sort((a, b) => (a.doneDate as string).localeCompare(b.doneDate as string));
	return out.sort((a, b) => a.name.localeCompare(b.name) || a.path.localeCompare(b.path));
}

/** The date a completion counts for in a streak: the occurrence it was (due, scheduled or start), else the done day. */
function occurrenceOf(t: Task): string {
	return referenceDate(t) ?? (t.doneDate as string);
}

/**
 * Streaks by occurrence. Completions are ordered by the occurrence they were; two neighbours are linked when the
 * second is the occurrence the rule gives after the first ('when done' rules: when it was done by then). The current
 * streak is the last chain, kept while the next occurrence has not passed (or has been done); a missed one ends it.
 */
export function habitStats(h: Habit, today: string): HabitStats {
	const rule = (h.history[0]?.recurrence ?? h.open?.recurrence) || null;
	const seen = new Map<string, Task>();
	for (const t of h.history) {
		const o = occurrenceOf(t);
		const prev = seen.get(o);
		if (!prev || (t.doneDate as string) < (prev.doneDate as string)) seen.set(o, t);
	}
	const occ = [...seen.entries()].sort((a, b) => a[0].localeCompare(b[0]));
	const days = new Set(h.history.map((t) => t.doneDate as string));
	const first = addDays(today, -(HABIT_RECENT_DAYS - 1));
	const recent = [...days].filter((d) => d >= first && d <= today).length;
	const base = { recent, total: h.history.length };
	if (occ.length === 0 || !rule) return { ...base, currentStreak: 0, bestStreak: 0 };

	const nextOf = (task: Task, o: string): string | null => nextReferenceDate(rule.rule, rule.whenDone ? (task.doneDate as string) : o);
	let best = 1;
	let run = 1;
	for (let i = 1; i < occ.length; i++) {
		const [o, t] = occ[i];
		const [po, pt] = occ[i - 1];
		const expected = nextOf(pt, po);
		const linked = expected !== null && (rule.whenDone ? (t.doneDate as string) <= expected : o === expected);
		run = linked ? run + 1 : 1;
		best = Math.max(best, run);
	}
	const [lastOcc, lastTask] = occ[occ.length - 1];
	const next = nextOf(lastTask, lastOcc);
	const alive = next === null || next >= today || (lastTask.doneDate as string) >= next;
	return { ...base, currentStreak: alive ? run : 0, bestStreak: best };
}

function weekdayMon(iso: string): number {
	const d = parseIsoDate(iso);
	return d ? (d.getUTCDay() + 6) % 7 : 0;
}

/** Columns of weeks (Monday first, 7 cells each) ending with the week of `today`; days after today are `future`. */
export function heatmapWeeks(h: Habit, today: string, weeks = HEATMAP_WEEKS): HeatmapCell[][] {
	const counts = new Map<string, number>();
	for (const t of h.history) counts.set(t.doneDate as string, (counts.get(t.doneDate as string) ?? 0) + 1);
	const start = addDays(addDays(today, -weekdayMon(today)), -7 * (weeks - 1));
	const out: HeatmapCell[][] = [];
	for (let w = 0; w < weeks; w++) {
		const col: HeatmapCell[] = [];
		for (let d = 0; d < 7; d++) {
			const date = addDays(start, w * 7 + d);
			const count = counts.get(date) ?? 0;
			col.push({ date, count, level: Math.min(count, 4) as HeatmapCell['level'], today: date === today, future: diffDays(today, date) > 0 });
		}
		out.push(col);
	}
	return out;
}

/** The open occurrences, one per habit (what the rail counts). */
export function openHabitTasks(tasks: Task[]): Task[] {
	return habitsOf(tasks).flatMap((h) => (h.open ? [h.open] : []));
}
