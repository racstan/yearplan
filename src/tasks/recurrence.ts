// Adapted from obsidian-tasks (https://github.com/obsidian-tasks-group/obsidian-tasks), MIT License.
// Copyright (c) 2021 Clare Macrae, Ilyas Landikov and Martin Schenck
import { RRule, type Options } from 'rrule';
import { addDays, diffDays, formatIsoDate, parseIsoDate } from './dates';
import { serializeTask, type TaskFormat } from './serialize';
import { isDone, type Task } from './task';

/** The date a Recurrence counts from: due, else scheduled, else start. */
export function referenceDate(task: Task): string | null {
	return task.dueDate ?? task.scheduledDate ?? task.startDate;
}

function endOfDay(iso: string): Date {
	const d = parseIsoDate(iso);
	if (!d) throw new Error(`Invalid date: ${iso}`);
	return new Date(d.getTime() + 86_400_000 - 1);
}

function monthIndex(d: Date): number {
	return d.getUTCFullYear() * 12 + d.getUTCMonth();
}

/**
 * The next reference date for a rule such as 'every week', counted from `base`
 * (the old reference date, or the completion date for 'when done'); null if the rule is not understood or ends.
 */
export function nextReferenceDate(rule: string, base: string): string | null {
	let options: Partial<Options> | null;
	try {
		options = RRule.parseText(rule);
	} catch {
		return null;
	}
	const start = parseIsoDate(base);
	if (!options || !start) return null;
	const build = (dtstart: Date): RRule => new RRule({ ...options, dtstart });
	let rrule = build(start);
	// rrule works in UTC and ignores time zones; so do all dates here.
	const after = endOfDay(base);
	let next = rrule.after(after);
	if (!next) return null;

	// 'every month' from the 31st must not skip February, and 'every year' from Feb 29 must not skip a year:
	// walk `after` back a day at a time until the next date lands within the asked number of months/years.
	const text = rrule.toText();
	const month = /every( \d+)? month(s)?(.*)?/.exec(text);
	const year = /every( \d+)? year(s)?(.*)?/.exec(text);
	const monthMode = month !== null && !text.includes(' on ');
	if (monthMode || year) {
		const skip = Number.parseInt((monthMode ? month[1] : year?.[1]) ?? '1', 10);
		const tooFar = (n: Date): boolean =>
			monthMode ? monthIndex(n) - monthIndex(cursor) > skip : n.getUTCFullYear() - cursor.getUTCFullYear() > skip;
		let cursor = after;
		for (let guard = 0; guard < 400 && next && tooFar(next); guard++) {
			cursor = new Date(cursor.getTime() - 86_400_000);
			const dayStart = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate()));
			rrule = build(dayStart);
			next = rrule.after(cursor);
		}
		if (!next) return null;
	}
	return formatIsoDate(next);
}

/**
 * The next occurrence of a recurring task: dates shifted by the same distance as the reference date moved,
 * open again, not done, with no id, dependencies or block link (as Tasks does). Fixed reminders are dropped,
 * since their moment has passed; relative ones move with the dates. Null when the task does not recur.
 * `completedOn` is 'YYYY-MM-DD'; it is the base for 'when done' rules and for tasks without any date.
 */
export function nextOccurrence(task: Task, completedOn: string): Task | null {
	if (!task.recurrence) return null;
	const reference = referenceDate(task);
	const base = task.recurrence.whenDone || !reference ? completedOn : reference;
	const nextRef = nextReferenceDate(task.recurrence.rule, base);
	if (!nextRef) return null;
	const shift = (date: string | null): string | null =>
		date === null || reference === null ? null : addDays(nextRef, diffDays(reference, date));
	return {
		...task,
		status: { symbol: ' ', type: 'TODO' },
		startDate: shift(task.startDate),
		scheduledDate: shift(task.scheduledDate),
		dueDate: shift(task.dueDate),
		doneDate: null,
		cancelledDate: null,
		id: '',
		dependsOn: [],
		blockLink: null,
		reminders: task.reminders.filter((r) => r.kind === 'relative'),
		originalMarkdown: '',
	};
}

/**
 * Completing a task: the lines that replace its line. For a recurring task that is the next occurrence
 * above the done line (like Tasks); otherwise just the done line.
 */
export function completeTask(task: Task, today: string, format: TaskFormat = 'emoji'): string[] {
	if (isDone(task)) return [serializeTask(task, format)];
	const done: Task = { ...task, status: { symbol: 'x', type: 'DONE' }, doneDate: today };
	const next = nextOccurrence(task, today);
	return next ? [serializeTask(next, format), serializeTask(done, format)] : [serializeTask(done, format)];
}
