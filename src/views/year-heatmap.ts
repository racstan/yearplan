// Pure: the Year heatmap's model: done Tasks per day of one year, laid out as week columns of seven days. No
// `obsidian` import; dates are 'YYYY-MM-DD' strings. Written for Yearplan; the layout (week columns, month labels,
// level buckets) follows heatmap-calendar-obsidian (Apache-2.0), no code copied.
import { addDays, diffDays, parseIsoDate } from '../tasks/dates';
import type { Task } from '../tasks/task';
import { densityLevel } from './calendar';

export interface HeatCell {
	date: string;
	count: number;
	/** 0 (none) to 4 (seven or more); drives the opacity. */
	level: 0 | 1 | 2 | 3 | 4;
}

export interface YearHeatmap {
	/** Week columns of 7 cells (first day of the week first); a day outside the year is null. */
	weeks: (HeatCell | null)[][];
	/** The week column each month starts in (the week holding its 1st), with the label. */
	months: { month: number; label: string; week: number }[];
	/** Done Tasks in the year. */
	total: number;
}

/** Done Tasks per day (by `doneDate`) within `year`. */
export function doneCounts(tasks: Task[], year: number): Map<string, number> {
	const out = new Map<string, number>();
	const prefix = `${year}-`;
	for (const t of tasks) {
		if (t.status.type !== 'DONE' || t.doneDate === null || !t.doneDate.startsWith(prefix)) continue;
		out.set(t.doneDate, (out.get(t.doneDate) ?? 0) + 1);
	}
	return out;
}

/** Days since the week started (0–6) for `iso`, when weeks start on `firstDow` (0 = Sunday). */
function weekdayOffset(iso: string, firstDow: number): number {
	const d = parseIsoDate(iso);
	return d ? (d.getUTCDay() - firstDow + 7) % 7 : 0;
}

/** The layout of `year`. `firstDow` is the locale's first day of the week (0 = Sunday); `monthNames` has 12 labels. */
export function yearHeatmap(tasks: Task[], year: number, firstDow: number, monthNames: readonly string[]): YearHeatmap {
	const counts = doneCounts(tasks, year);
	const jan1 = `${year}-01-01`;
	const dec31 = `${year}-12-31`;
	const start = addDays(jan1, -weekdayOffset(jan1, firstDow));
	const columns = Math.floor(diffDays(start, dec31) / 7) + 1;
	const weeks: (HeatCell | null)[][] = [];
	let total = 0;
	for (let w = 0; w < columns; w++) {
		const col: (HeatCell | null)[] = [];
		for (let d = 0; d < 7; d++) {
			const date = addDays(start, w * 7 + d);
			if (date < jan1 || date > dec31) {
				col.push(null);
				continue;
			}
			const count = counts.get(date) ?? 0;
			total += count;
			col.push({ date, count, level: densityLevel(count) });
		}
		weeks.push(col);
	}
	const months = Array.from({ length: 12 }, (_, month) => {
		const first = `${year}-${String(month + 1).padStart(2, '0')}-01`;
		return { month, label: monthNames[month] ?? '', week: Math.floor(diffDays(start, first) / 7) };
	});
	return { weeks, months, total };
}
