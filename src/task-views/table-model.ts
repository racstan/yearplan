// Pure: the Table view's columns, sorting and filtering. No obsidian import. Written for Yearplan.
import { isDone, type Priority, type Task } from '../tasks/task';

export const TABLE_SORT_KEYS = ['task', 'status', 'priority', 'scheduled', 'due', 'start', 'estimate', 'tags', 'note'] as const;
export type TableSortKey = (typeof TABLE_SORT_KEYS)[number];
export type SortDir = 'asc' | 'desc';

export function isTableSortKey(v: unknown): v is TableSortKey {
	return typeof v === 'string' && (TABLE_SORT_KEYS as readonly string[]).includes(v);
}

export const PRIORITY_LABELS: Record<Priority, string> = { highest: 'Highest', high: 'High', medium: 'Medium', none: 'None', low: 'Low', lowest: 'Lowest' };
export const STATUS_LABELS: Record<Task['status']['type'], string> = { TODO: 'To do', IN_PROGRESS: 'In progress', DONE: 'Done', CANCELLED: 'Cancelled' };

/** Highest first when ascending. */
export const PRIORITY_RANK: Record<Priority, number> = { highest: 0, high: 1, medium: 2, none: 3, low: 4, lowest: 5 };
const STATUS_RANK: Record<Task['status']['type'], number> = { TODO: 0, IN_PROGRESS: 1, DONE: 2, CANCELLED: 3 };

/** The file name of a note path without folder or extension. */
export function noteName(path: string): string {
	const file = path.slice(path.lastIndexOf('/') + 1);
	return file.replace(/\.md$/i, '');
}

/** Clicking header `key`: asc, then desc, then off. A different column starts at asc. */
export function nextSort(sort: TableSortKey | null, dir: SortDir, key: TableSortKey): { sort: TableSortKey | null; dir: SortDir } {
	if (sort !== key) return { sort: key, dir: 'asc' };
	if (dir === 'asc') return { sort: key, dir: 'desc' };
	return { sort: null, dir: 'asc' };
}

/** A string or number to order by; null = empty (always last). */
function sortValue(t: Task, key: TableSortKey): string | number | null {
	switch (key) {
		case 'task':
			return t.description.toLowerCase();
		case 'status':
			return STATUS_RANK[t.status.type];
		case 'priority':
			return PRIORITY_RANK[t.priority];
		case 'scheduled':
			return t.scheduledDate;
		case 'due':
			return t.dueDate;
		case 'start':
			return t.startDate;
		case 'estimate':
			return t.estimateMinutes;
		case 'tags':
			return t.tags.length ? t.tags.join(' ').toLowerCase() : null;
		case 'note':
			return noteName(t.path).toLowerCase();
	}
}

export interface TableQuery {
	sort: TableSortKey | null;
	dir: SortDir;
	showDone: boolean;
	filter: string;
}

/** Whether every word of `filter` is in the description, a tag or the path (case ignored). */
export function matchesFilter(t: Task, filter: string): boolean {
	const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
	if (words.length === 0) return true;
	const hay = `${t.description} ${t.tags.join(' ')} ${t.path}`.toLowerCase();
	return words.every((w) => hay.includes(w));
}

/** The rows to show: filtered, done Tasks left out unless asked for, then sorted (a stable sort; empty cells last). */
export function tableRows(tasks: Task[], q: TableQuery): Task[] {
	const rows = tasks.filter((t) => (q.showDone || !isDone(t)) && matchesFilter(t, q.filter));
	const key = q.sort;
	if (!key) return rows;
	const sign = q.dir === 'asc' ? 1 : -1;
	return rows
		.map((t, i) => ({ t, i, v: sortValue(t, key) }))
		.sort((a, b) => {
			if (a.v === null || b.v === null) return a.v === b.v ? a.i - b.i : a.v === null ? 1 : -1;
			if (a.v === b.v) return a.i - b.i;
			return (a.v < b.v ? -1 : 1) * sign;
		})
		.map((x) => x.t);
}
