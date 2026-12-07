// Pure calendar maths for the yearplan view: period ranges, month and week grids, and which Tasks fall on
// which day. No `obsidian` import: moment is passed in (weeks follow its locale).
import { isFeatureOn, type Features } from '../features';
import type { Moment, MomentFn } from '../journal/period';
import type { Task } from '../tasks/task';

export type ViewMode = 'year' | 'quarter' | 'month' | 'week' | 'day';

export const VIEW_MODES: readonly ViewMode[] = ['year', 'quarter', 'month', 'week', 'day'];

/** The mode to show: `mode` when enabled, else the next enabled one after it in `VIEW_MODES` order (wrapping); null when none. */
export function effectiveMode(mode: ViewMode, enabled: readonly ViewMode[]): ViewMode | null {
	if (enabled.includes(mode)) return mode;
	const from = VIEW_MODES.indexOf(mode);
	for (let i = 1; i <= VIEW_MODES.length; i++) {
		const next = VIEW_MODES[(from + i) % VIEW_MODES.length];
		if (enabled.includes(next)) return next;
	}
	return null;
}

/** The view modes whose switch (`view.<mode>`) is on, in `VIEW_MODES` order. */
export function enabledModes(features: Features): ViewMode[] {
	return VIEW_MODES.filter((m) => isFeatureOn(features, `view.${m}`));
}

export const MODE_NAMES: Record<ViewMode, string> = {
	year: 'Year',
	quarter: 'Quarter',
	month: 'Month',
	week: 'Week',
	day: 'Day',
};

export const ISO = 'YYYY-MM-DD';

export interface DateRange {
	/** 'YYYY-MM-DD', inclusive. */
	from: string;
	/** 'YYYY-MM-DD', inclusive. */
	to: string;
}

export interface GridDay {
	date: string;
	/** Day of the month, 1–31. */
	day: number;
	inMonth: boolean;
	weekend: boolean;
}

/** The dates a mode shows around `date`. */
export function periodRange(date: Moment, mode: ViewMode): DateRange {
	const unit = mode === 'week' ? 'week' : mode;
	return { from: date.clone().startOf(unit).format(ISO), to: date.clone().endOf(unit).format(ISO) };
}

/** The date one period before or after `date`. */
export function stepPeriod(date: Moment, mode: ViewMode, dir: -1 | 1): Moment {
	return date.clone().add(dir, mode);
}

/** "2026", "Q2 2026", "October 2026", "12–18 Oct 2026", "Mon 12 Oct 2026". */
export function periodTitle(date: Moment, mode: ViewMode): string {
	switch (mode) {
		case 'year':
			return date.format('YYYY');
		case 'quarter':
			return `Q${date.quarter()} ${date.format('YYYY')}`;
		case 'month':
			return date.format('MMMM YYYY');
		case 'week': {
			const start = date.clone().startOf('week');
			const end = date.clone().endOf('week');
			return start.month() === end.month()
				? `${start.format('D')}–${end.format('D MMM YYYY')}`
				: `${start.format('D MMM')} – ${end.format('D MMM YYYY')}`;
		}
		case 'day':
			return date.format('ddd D MMM YYYY');
	}
}

/** Weekday short names in locale order, starting on the locale's first day of the week. */
export function weekdayNames(m: MomentFn): string[] {
	const start = m().startOf('week');
	return [0, 1, 2, 3, 4, 5, 6].map((i) => start.clone().add(i, 'day').format('ddd'));
}

const isWeekend = (d: Moment) => d.day() === 0 || d.day() === 6;

/** Whole weeks covering the month of `date`, with the days before and after it. */
export function monthGrid(date: Moment): GridDay[][] {
	const first = date.clone().startOf('month');
	const month = first.month();
	const cursor = first.clone().startOf('week');
	const end = first.clone().endOf('month').endOf('week');
	const weeks: GridDay[][] = [];
	while (cursor.isSameOrBefore(end, 'day')) {
		const week: GridDay[] = [];
		for (let i = 0; i < 7; i++) {
			week.push({ date: cursor.format(ISO), day: cursor.date(), inMonth: cursor.month() === month, weekend: isWeekend(cursor) });
			cursor.add(1, 'day');
		}
		weeks.push(week);
	}
	return weeks;
}

/** The seven dates of the week holding `date`. */
export function weekDays(date: Moment): string[] {
	const start = date.clone().startOf('week');
	return [0, 1, 2, 3, 4, 5, 6].map((i) => start.clone().add(i, 'day').format(ISO));
}

/** The day a Task shows on in calendars: its Scheduled date, else its Due date. */
export function taskDay(task: Task): string | null {
	return task.scheduledDate ?? task.dueDate;
}

/**
 * The date fields a drag to `day` changes: the date that placed the Task where it was dragged from, by the same rule
 * as `taskDay` (Scheduled, else Due). A Task with neither gets a Scheduled date. Other dates are left alone.
 */
export function movedDates(task: Task, day: string): Pick<Task, 'scheduledDate' | 'dueDate'> {
	if (task.scheduledDate !== null || task.dueDate === null) return { scheduledDate: day, dueDate: task.dueDate };
	return { scheduledDate: null, dueDate: day };
}

/** Tasks per day in `range`, by `taskDay`. */
export function tasksByDay(tasks: Task[], range: DateRange): Map<string, Task[]> {
	const out = new Map<string, Task[]>();
	for (const task of tasks) {
		const day = taskDay(task);
		if (day === null || day < range.from || day > range.to) continue;
		const list = out.get(day);
		if (list) list.push(task);
		else out.set(day, [task]);
	}
	return out;
}

/** Density bucket for the Year heat map: 0 none, 1 one, 2 two–three, 3 four–six, 4 seven or more. */
export function densityLevel(count: number): 0 | 1 | 2 | 3 | 4 {
	if (count <= 0) return 0;
	if (count === 1) return 1;
	if (count <= 3) return 2;
	if (count <= 6) return 3;
	return 4;
}

export interface YearMonth {
	/** 0–11. */
	month: number;
	name: string;
	/** First day of the month, 'YYYY-MM-DD'. */
	date: string;
	weeks: GridDay[][];
	/** Task count per day of this month. */
	counts: Map<string, number>;
}

/** The 12 month cards of Year mode: mini calendars with Task counts. */
export function yearModel(m: MomentFn, year: number, tasks: Task[]): YearMonth[] {
	const byDay = tasksByDay(tasks, { from: `${year}-01-01`, to: `${year}-12-31` });
	const months: YearMonth[] = [];
	for (let month = 0; month < 12; month++) {
		const first = m({ year, month, date: 1 });
		const weeks = monthGrid(first);
		const counts = new Map<string, number>();
		for (const day of weeks.flat()) {
			if (!day.inMonth) continue;
			const n = byDay.get(day.date)?.length ?? 0;
			if (n > 0) counts.set(day.date, n);
		}
		months.push({ month, name: first.format('MMMM'), date: first.format(ISO), weeks, counts });
	}
	return months;
}

export interface QuarterWeek {
	/** First day of the week, 'YYYY-MM-DD'. */
	start: string;
	tasks: Task[];
}

export interface QuarterMonth {
	month: number;
	name: string;
	date: string;
	weeks: QuarterWeek[];
}

/** Quarter mode: its three months, each with its Tasks grouped by the week they fall in. */
export function quarterModel(date: Moment, tasks: Task[]): QuarterMonth[] {
	const start = date.clone().startOf('quarter');
	const months: QuarterMonth[] = [];
	for (let i = 0; i < 3; i++) {
		const first = start.clone().add(i, 'month');
		const range = { from: first.format(ISO), to: first.clone().endOf('month').format(ISO) };
		const byDay = tasksByDay(tasks, range);
		const weeks = new Map<string, Task[]>();
		for (const [day, dayTasks] of [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b))) {
			const weekStart = first.clone().set({ year: +day.slice(0, 4), month: +day.slice(5, 7) - 1, date: +day.slice(8, 10) }).startOf('week').format(ISO);
			weeks.set(weekStart, [...(weeks.get(weekStart) ?? []), ...dayTasks]);
		}
		months.push({
			month: first.month(),
			name: first.format('MMMM'),
			date: range.from,
			weeks: [...weeks.entries()].map(([s, ts]) => ({ start: s, tasks: ts })),
		});
	}
	return months;
}
