// Pure Carry-over: which unfinished Tasks to show in today's Daily note, and the optional copy section.
// The copy section is adapted from obsidian-rollover-daily-todos (https://github.com/lumoe/obsidian-rollover-daily-todos), MIT License.
// Copyright (c) 2022 Lukas Mölschl
import { addDays } from '../tasks/dates';
import { isOpen, type Task } from '../tasks/task';

export interface CarryOverOptions {
	/** The Daily note date ('YYYY-MM-DD') for a path, or null when the path is not a Daily note. */
	dailyDate: (path: string) => string | null;
	/** Daily notes older than this many days are ignored (default 30). */
	lookbackDays?: number;
}

export const DEFAULT_LOOKBACK_DAYS = 30;

/** The date a Task is "from": its Daily note's date, else its scheduled or due date. */
function sourceDate(task: Task, daily: string | null): string {
	return daily ?? task.scheduledDate ?? task.dueDate ?? '';
}

/**
 * Unfinished Tasks that lie in a Daily note dated before `today` (within the lookback), plus unfinished Tasks
 * scheduled or due before `today` wherever they are. Tasks not yet started are left out. Oldest first.
 */
export function carryOverTasks(tasks: Task[], today: string, opts: CarryOverOptions): Task[] {
	const earliest = addDays(today, -(opts.lookbackDays ?? DEFAULT_LOOKBACK_DAYS));
	const seen = new Set<string>();
	const picked: { task: Task; from: string }[] = [];
	for (const task of tasks) {
		if (!isOpen(task)) continue;
		if (task.startDate !== null && task.startDate > today) continue;
		const daily = opts.dailyDate(task.path);
		if (daily === today) continue; // already in today's note
		const inRecentDaily = daily !== null && daily < today && daily >= earliest;
		const late = (task.scheduledDate !== null && task.scheduledDate < today) || (task.dueDate !== null && task.dueDate < today);
		if (!inRecentDaily && !late) continue;
		const key = `${task.path}:${task.lineNumber}`;
		if (seen.has(key)) continue;
		seen.add(key);
		picked.push({ task, from: sourceDate(task, daily) });
	}
	picked.sort((a, b) => a.from.localeCompare(b.from) || a.task.path.localeCompare(b.task.path) || a.task.lineNumber - b.task.lineNumber);
	return picked.map((p) => p.task);
}

/** Groups Tasks by their note, keeping the order of first appearance. */
export function groupByNote(tasks: Task[]): { path: string; tasks: Task[] }[] {
	const groups = new Map<string, Task[]>();
	for (const t of tasks) {
		const g = groups.get(t.path);
		if (g) g.push(t);
		else groups.set(t.path, [t]);
	}
	return [...groups].map(([path, ts]) => ({ path, tasks: ts }));
}

export const CARRIED_OVER_HEADING = '## Carried over';

/** The most recent Daily note before `today` that has Tasks: its path and date. */
export function previousDailyNote(tasks: Task[], today: string, dailyDate: CarryOverOptions['dailyDate']): { path: string; date: string } | null {
	let best: { path: string; date: string } | null = null;
	for (const t of tasks) {
		const d = dailyDate(t.path);
		if (d !== null && d < today && (best === null || d > best.date)) best = { path: t.path, date: d };
	}
	return best;
}

/** Copy mode: the text to append to a new Daily note — the previous Daily note's unfinished Tasks. '' when none. */
export function carryOverCopySection(tasks: Task[], today: string, dailyDate: CarryOverOptions['dailyDate']): string {
	const prev = previousDailyNote(tasks, today, dailyDate);
	if (!prev) return '';
	const lines = tasks
		.filter((t) => t.path === prev.path && isOpen(t))
		.sort((a, b) => a.lineNumber - b.lineNumber)
		.map((t) => t.originalMarkdown)
		.filter((l) => l !== '');
	if (lines.length === 0) return '';
	return `${CARRIED_OVER_HEADING}\n\n${lines.join('\n')}\n`;
}
