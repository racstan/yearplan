// Pure edits of a note's text for the yearplan view: replace a Task's line (guarded by the line as read),
// build a quick-capture line, and append a line. Line endings of the note are kept. No `obsidian` import.
import type { MomentFn } from '../journal/period';
import { parseEstimate } from '../tasks/fields';
import { postponeTask, type PostponeBy } from '../tasks/postpone';
import { clockIn, clockOut } from '../tasks/time-tracking';
import { parseTaskLine } from '../tasks/parse';
import { serializeTask, type TaskFormat } from '../tasks/serialize';
import { statusFromSymbol, type Priority, type Task } from '../tasks/task';
import { setTimeRange, type TimeRange } from './time-block';

const eolOf = (data: string) => (data.includes('\r\n') ? '\r\n' : '\n');

/** `data` with the Task's line swapped for `lines`; null when the line no longer reads as it did. */
export function replaceTaskLine(data: string, task: Task, lines: string[]): string | null {
	const eol = eolOf(data);
	const all = data.split(eol);
	if (all[task.lineNumber] !== task.originalMarkdown) return null;
	all.splice(task.lineNumber, 1, ...lines);
	return all.join(eol);
}

/** `data` with `line` added at the end, on a line of its own. */
export function appendLine(data: string, line: string): string {
	const eol = eolOf(data);
	if (data === '') return `${line}${eol}`;
	const body = data.endsWith(eol) ? data : `${data}${eol}`;
	return `${body}${line}${eol}`;
}

/** The Task line with a Time block on `day`: the range at the start of its text and ⏳ set to that day. */
export function timeBlockLine(task: Task, day: string, range: TimeRange, format: TaskFormat = 'emoji'): string {
	return serializeTask({ ...task, description: setTimeRange(task.description, range), scheduledDate: day }, format);
}

/** The Task line with status symbol `symbol`. Leaving Done or Cancelled drops the done and cancelled dates. */
export function statusLine(task: Task, symbol: string, format: TaskFormat = 'emoji'): string {
	const status = statusFromSymbol(symbol);
	const closed = status.type === 'DONE' || status.type === 'CANCELLED';
	return serializeTask({ ...task, status, ...(closed ? {} : { doneDate: null, cancelledDate: null }) }, format);
}

/** The Task line with priority `priority`. */
export function priorityLine(task: Task, priority: Priority, format: TaskFormat = 'emoji'): string {
	return serializeTask({ ...task, priority }, format);
}

/**
 * The Task line after a Roadmap bar moved or was resized to `start`..`end` (inclusive days). The bar starts at the start
 * date, else the scheduled date, and ends at the due date; the dates the bar was drawn from are the ones rewritten. With
 * no start or scheduled date a changed start adds a start date; a one-day bar that grew gets a due date.
 */
export function roadmapDatesLine(task: Task, start: string, end: string, format: TaskFormat = 'emoji'): string {
	const next: Task = { ...task };
	if (task.startDate !== null) next.startDate = start;
	else if (task.scheduledDate !== null) next.scheduledDate = start;
	else if (start !== end) next.startDate = start;
	if (task.dueDate !== null || start !== end) next.dueDate = end;
	return serializeTask(next, format);
}

export interface CaptureInput {
	text: string;
	scheduled?: string | null;
	due?: string | null;
	goal?: string | null;
	/** '90m', '1h30m'… */
	estimate?: string | null;
}

/** The Markdown line a quick capture adds; null when there is no text. Fields typed into the text are kept. */
export function captureLine(input: CaptureInput, format: TaskFormat = 'emoji'): string | null {
	const text = input.text.trim();
	if (!text) return null;
	const task = parseTaskLine(`- [ ] ${text}`, { path: '', lineNumber: 0 });
	if (!task) return null;
	if (input.scheduled) task.scheduledDate = input.scheduled;
	if (input.due) task.dueDate = input.due;
	if (input.goal?.trim()) task.goal = input.goal.trim();
	const estimate = input.estimate ? parseEstimate(input.estimate) : null;
	if (estimate !== null) task.estimateMinutes = estimate;
	return serializeTask(task, format);
}

/** The Task line after Postpone: Start, Scheduled and Due moved as `postponeTask` says. */
export function postponeLine(task: Task, by: PostponeBy, today: string, m: MomentFn, format: TaskFormat = 'emoji'): string {
	return serializeTask({ ...task, ...postponeTask(task, by, today, m) }, format);
}

/** The Task line clocked in or out at `now`. */
export function clockLine(task: Task, on: boolean, now: Date, format: TaskFormat = 'emoji'): string {
	return serializeTask(on ? clockIn(task, now) : clockOut(task, now), format);
}
