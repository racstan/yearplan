// Pure: the sidebar mini calendar's model: the weeks of one month with a week number, a Task count per day and the
// day marks. No `obsidian` import: moment is passed in (weeks and week numbers follow its locale). Written for
// Yearplan; the idea (week numbers, dots under busy days) follows obsidian-calendar-plugin (MIT).
import type { Moment } from '../journal/period';
import { isOpen, type Task } from '../tasks/task';
import { ISO, monthGrid, taskDay } from './calendar';

export interface MiniDay {
	date: string;
	day: number;
	inMonth: boolean;
	isToday: boolean;
	isSelected: boolean;
	/** Open Tasks on the day (by `taskDay`). */
	count: number;
	/** An open Task on the day is past its Due date (the day is before today). */
	overdue: boolean;
}

export interface MiniWeek {
	/** Locale week number of the week. */
	number: number;
	/** First day of the week, 'YYYY-MM-DD'. */
	start: string;
	days: MiniDay[];
}

/** Dots to draw under a day: 0 for none, then 1–3 by count. */
export function dotCount(count: number): 0 | 1 | 2 | 3 {
	return count <= 0 ? 0 : count >= 3 ? 3 : (count as 1 | 2);
}

/** The month of `month` as weeks. `today` and `selected` are 'YYYY-MM-DD'. */
export function miniMonth(month: Moment, tasks: Task[], today: string, selected: string): MiniWeek[] {
	const grid = monthGrid(month);
	const first = grid[0][0].date;
	const last = grid[grid.length - 1][6].date;
	const counts = new Map<string, number>();
	const overdue = new Set<string>();
	for (const t of tasks) {
		if (!isOpen(t)) continue;
		const day = taskDay(t);
		if (day === null || day < first || day > last) continue;
		counts.set(day, (counts.get(day) ?? 0) + 1);
		if (t.dueDate !== null && t.dueDate < today && day === t.dueDate) overdue.add(day);
	}
	return grid.map((week) => ({
		number: month.clone().set({ year: +week[0].date.slice(0, 4), month: +week[0].date.slice(5, 7) - 1, date: +week[0].date.slice(8, 10) }).week(),
		start: week[0].date,
		days: week.map((d) => ({
			date: d.date,
			day: d.day,
			inMonth: d.inMonth,
			isToday: d.date === today,
			isSelected: d.date === selected,
			count: counts.get(d.date) ?? 0,
			overdue: overdue.has(d.date),
		})),
	}));
}

/** The first day of the month `delta` months from `month`, 'YYYY-MM-DD'. */
export function shiftMonth(month: Moment, delta: number): string {
	return month.clone().startOf('month').add(delta, 'month').format(ISO);
}
