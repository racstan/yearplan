// Pure: Postpone (snooze) a Task. No `obsidian` import; moment is injected (as in views/calendar.ts).
import type { MomentFn } from '../journal/period';
import { addDays, diffDays } from './dates';
import type { Task } from './task';

export type PostponeBy = '1d' | '1w' | 'nextMonday' | { days: number };

export interface PostponedDates {
	startDate: string | null;
	scheduledDate: string | null;
	dueDate: string | null;
}

/** First Monday strictly after `date`. */
function nextMondayAfter(date: string, m: MomentFn): string {
	const weekday = m(date, 'YYYY-MM-DD').isoWeekday(); // 1 = Monday … 7 = Sunday
	return addDays(date, 8 - weekday);
}

/**
 * The Start, Scheduled and Due dates after postponing. The placing date (Scheduled, else Due, else Start) moves by the
 * amount, measured from today when it is already past, and the other dates that are set move by the same number of
 * days. 'nextMonday' lands the placing date on the first Monday after it (or after today, when it is past). An undated
 * Task gets a Scheduled date.
 */
export function postponeTask(task: Task, by: PostponeBy, today: string, m: MomentFn): PostponedDates {
	const placing = task.scheduledDate ?? task.dueDate ?? task.startDate;
	const amount = by === '1d' ? 1 : by === '1w' ? 7 : typeof by === 'object' ? Math.max(0, Math.round(by.days)) : 0;
	const target = (from: string): string => (by === 'nextMonday' ? nextMondayAfter(from, m) : addDays(from, amount));
	if (placing === null) return { startDate: null, scheduledDate: target(today), dueDate: null };
	const base = placing < today ? today : placing;
	const shift = diffDays(placing, target(base));
	const move = (d: string | null): string | null => (d === null ? null : addDays(d, shift));
	return { startDate: move(task.startDate), scheduledDate: move(task.scheduledDate), dueDate: move(task.dueDate) };
}
