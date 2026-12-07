// Pure: the Yearplan query language, used by ```yearplan code blocks and Saved filters. One instruction per line,
// case-insensitive. The language is modelled on the query language of obsidian-tasks
// (https://github.com/obsidian-tasks-group/obsidian-tasks), MIT License, Copyright (c) 2021 Clare Macrae,
// Ilyas Landikov and Martin Schenck: same phrases for filters, sort and group, a smaller set, own implementation.
// No `obsidian` import; the moment function is injected.
import type { MomentFn } from '../journal/period';
import { isValidIsoDate } from '../tasks/dates';
import { isDone, type Priority, type Task } from '../tasks/task';
import type { TaskViewGroup } from '../task-views/task-views';

export type DateField = 'due' | 'scheduled' | 'start' | 'happens';
export type DateRange = 'today' | 'tomorrow' | 'thisWeek' | 'nextWeek' | 'thisMonth';
/** A literal 'YYYY-MM-DD', or a word resolved against today when the query runs. */
export type DateRef = string;
export type SortKey = 'due' | 'scheduled' | 'start' | 'priority' | 'description' | 'path';
export type GroupKey = 'due' | 'scheduled' | 'priority' | 'path' | 'tag' | 'status';

export type Filter =
	| { kind: 'done'; done: boolean }
	| { kind: 'date'; field: DateField; op: 'before' | 'after' | 'on'; date: DateRef }
	| { kind: 'range'; field: DateField; range: DateRange }
	| { kind: 'hasDate'; field: Exclude<DateField, 'happens'>; has: boolean }
	| { kind: 'priority'; op: 'is' | 'above' | 'below'; value: Priority }
	| { kind: 'tag'; include: boolean; text: string }
	| { kind: 'path'; include: boolean; text: string }
	| { kind: 'description'; text: string }
	| { kind: 'recurring' };

export interface SortSpec {
	key: SortKey;
	reverse: boolean;
}

export interface Query {
	filters: Filter[];
	sort: SortSpec[];
	groupBy?: GroupKey;
	limit?: number;
	/** One message per line that could not be read, with its line number. */
	errors: string[];
}

const PRIORITIES: readonly Priority[] = ['highest', 'high', 'medium', 'none', 'low', 'lowest'];
const PRIORITY_RANK: Record<Priority, number> = { highest: 0, high: 1, medium: 2, none: 3, low: 4, lowest: 5 };
const WORD_DATES = ['today', 'tomorrow', 'yesterday'];
const RANGES: Record<string, DateRange> = { today: 'today', tomorrow: 'tomorrow', 'this week': 'thisWeek', 'next week': 'nextWeek', 'this month': 'thisMonth' };

const fieldOf = (word: string): DateField => (word.startsWith('start') ? 'start' : (word as DateField));

/** Parses query text; a line it cannot read goes into `errors` and the rest still applies. */
export function parseQuery(text: string): Query {
	const q: Query = { filters: [], sort: [], errors: [] };
	const lines = text.split(/\r?\n/);
	lines.forEach((raw, i) => {
		const line = raw.trim().replace(/\s+/g, ' ');
		if (line === '' || line.startsWith('#')) return;
		let m: RegExpExecArray | null;

		if ((m = /^(not done|done)$/i.exec(line))) {
			q.filters.push({ kind: 'done', done: m[1].toLowerCase() === 'done' });
		} else if ((m = /^(due|scheduled|starts?|happens) (before|after|on) (\S+)$/i.exec(line))) {
			const date = m[3].toLowerCase();
			if (!WORD_DATES.includes(date) && !(/^\d{4}-\d{2}-\d{2}$/.test(date) && isValidIsoDate(date))) {
				q.errors.push(`Line ${i + 1}: "${m[3]}" is not a date (use YYYY-MM-DD, today, tomorrow or yesterday)`);
				return;
			}
			q.filters.push({ kind: 'date', field: fieldOf(m[1].toLowerCase()), op: m[2].toLowerCase() as 'before' | 'after' | 'on', date });
		} else if ((m = /^(due|scheduled|starts?|happens) (today|tomorrow|this week|next week|this month)$/i.exec(line))) {
			q.filters.push({ kind: 'range', field: fieldOf(m[1].toLowerCase()), range: RANGES[m[2].toLowerCase()] });
		} else if ((m = /^(no|has) (due|scheduled|start) date$/i.exec(line))) {
			q.filters.push({ kind: 'hasDate', field: m[2].toLowerCase() as 'due' | 'scheduled' | 'start', has: m[1].toLowerCase() === 'has' });
		} else if ((m = /^priority is (?:(above|below) )?(\w+)$/i.exec(line))) {
			const value = m[2].toLowerCase() as Priority;
			if (!PRIORITIES.includes(value)) {
				q.errors.push(`Line ${i + 1}: "${m[2]}" is not a priority (${PRIORITIES.join(', ')})`);
				return;
			}
			q.filters.push({ kind: 'priority', op: (m[1]?.toLowerCase() as 'above' | 'below' | undefined) ?? 'is', value });
		} else if ((m = /^tag (includes|does not include) (.+)$/i.exec(line))) {
			q.filters.push({ kind: 'tag', include: m[1].toLowerCase() === 'includes', text: m[2].replace(/^#/, '').toLowerCase() });
		} else if ((m = /^path (includes|does not include) (.+)$/i.exec(line))) {
			q.filters.push({ kind: 'path', include: m[1].toLowerCase() === 'includes', text: m[2].toLowerCase() });
		} else if ((m = /^description includes (.+)$/i.exec(line))) {
			q.filters.push({ kind: 'description', text: m[1].toLowerCase() });
		} else if (/^is recurring$/i.test(line)) {
			q.filters.push({ kind: 'recurring' });
		} else if ((m = /^sort by (due|scheduled|start|priority|description|path)( reverse)?$/i.exec(line))) {
			q.sort.push({ key: m[1].toLowerCase() as SortKey, reverse: m[2] !== undefined });
		} else if ((m = /^group by (due|scheduled|priority|path|tag|status)$/i.exec(line))) {
			q.groupBy = m[1].toLowerCase() as GroupKey;
		} else if ((m = /^limit (\d+)$/i.exec(line))) {
			q.limit = Number(m[1]);
		} else {
			q.errors.push(`Line ${i + 1}: cannot read "${line}"`);
		}
	});
	return q;
}

interface Resolver {
	day(ref: DateRef): string;
	range(r: DateRange): [string, string];
}

function resolver(today: string, m: MomentFn): Resolver {
	const t = m(today, 'YYYY-MM-DD');
	const fmt = (x: ReturnType<MomentFn>) => x.format('YYYY-MM-DD');
	return {
		day: (ref) => (ref === 'today' ? today : ref === 'tomorrow' ? fmt(t.clone().add(1, 'day')) : ref === 'yesterday' ? fmt(t.clone().subtract(1, 'day')) : ref),
		range: (r) => {
			switch (r) {
				case 'today':
					return [today, today];
				case 'tomorrow': {
					const d = fmt(t.clone().add(1, 'day'));
					return [d, d];
				}
				case 'thisWeek':
					return [fmt(t.clone().startOf('week')), fmt(t.clone().endOf('week'))];
				case 'nextWeek': {
					const n = t.clone().add(1, 'week');
					return [fmt(n.clone().startOf('week')), fmt(n.clone().endOf('week'))];
				}
				case 'thisMonth':
					return [fmt(t.clone().startOf('month')), fmt(t.clone().endOf('month'))];
			}
		},
	};
}

/** The dates a field looks at: `happens` is any of the Task's start, scheduled and due dates. */
function datesOf(t: Task, field: DateField): string[] {
	const all = field === 'happens' ? [t.startDate, t.scheduledDate, t.dueDate] : [field === 'due' ? t.dueDate : field === 'scheduled' ? t.scheduledDate : t.startDate];
	return all.filter((d): d is string => d !== null);
}

function matches(t: Task, f: Filter, r: Resolver): boolean {
	switch (f.kind) {
		case 'done':
			return isDone(t) === f.done;
		case 'date': {
			const d = r.day(f.date);
			const dates = datesOf(t, f.field);
			return f.op === 'before' ? dates.some((x) => x < d) : f.op === 'after' ? dates.some((x) => x > d) : dates.some((x) => x === d);
		}
		case 'range': {
			const [from, to] = r.range(f.range);
			return datesOf(t, f.field).some((x) => x >= from && x <= to);
		}
		case 'hasDate':
			return (datesOf(t, f.field).length > 0) === f.has;
		case 'priority': {
			const a = PRIORITY_RANK[t.priority];
			const b = PRIORITY_RANK[f.value];
			return f.op === 'is' ? a === b : f.op === 'above' ? a < b : a > b;
		}
		case 'tag': {
			const has = t.tags.some((tag) => tag.toLowerCase().replace(/^#/, '').includes(f.text));
			return has === f.include;
		}
		case 'path':
			return t.path.toLowerCase().includes(f.text) === f.include;
		case 'description':
			return t.description.toLowerCase().includes(f.text);
		case 'recurring':
			return t.recurrence !== null;
	}
}

/** A comparable value; null (empty) sorts last in both directions. */
function sortValue(t: Task, key: SortKey): string | number | null {
	switch (key) {
		case 'due':
			return t.dueDate;
		case 'scheduled':
			return t.scheduledDate;
		case 'start':
			return t.startDate;
		case 'priority':
			return PRIORITY_RANK[t.priority];
		case 'description':
			return t.description.toLowerCase();
		case 'path':
			return t.path.toLowerCase();
	}
}

function sortTasks(tasks: Task[], sort: SortSpec[]): Task[] {
	const base = tasks.map((t, i) => ({ t, i }));
	base.sort((a, b) => {
		for (const s of sort) {
			const va = sortValue(a.t, s.key);
			const vb = sortValue(b.t, s.key);
			if (va === vb) continue;
			if (va === null) return 1;
			if (vb === null) return -1;
			const c = va < vb ? -1 : 1;
			return s.reverse ? -c : c;
		}
		return a.i - b.i;
	});
	return base.map((x) => x.t);
}

const STATUS_NAMES: Record<Task['status']['type'], string> = { TODO: 'To do', IN_PROGRESS: 'In progress', DONE: 'Done', CANCELLED: 'Cancelled' };
const STATUS_ORDER: Task['status']['type'][] = ['TODO', 'IN_PROGRESS', 'DONE', 'CANCELLED'];
const PRIORITY_LABEL: Record<Priority, string> = { highest: 'Highest', high: 'High', medium: 'Medium', none: 'No priority', low: 'Low', lowest: 'Lowest' };

function groupTasks(tasks: Task[], by: GroupKey): TaskViewGroup[] {
	const map = new Map<string, { label: string; date?: string; order: string; tasks: Task[] }>();
	const put = (key: string, label: string, order: string, t: Task, date?: string) => {
		const g = map.get(key);
		if (g) g.tasks.push(t);
		else map.set(key, { label, order, tasks: [t], ...(date ? { date } : {}) });
	};
	for (const t of tasks) {
		switch (by) {
			case 'due':
			case 'scheduled': {
				const d = by === 'due' ? t.dueDate : t.scheduledDate;
				if (d) put(d, d, `0${d}`, t, d);
				else put('none', `No ${by} date`, '1', t);
				break;
			}
			case 'priority':
				put(t.priority, PRIORITY_LABEL[t.priority], String(PRIORITY_RANK[t.priority]), t);
				break;
			case 'path':
				put(t.path, t.path.replace(/\.md$/, ''), t.path.toLowerCase(), t);
				break;
			case 'tag':
				if (t.tags.length === 0) put('none', 'No tag', '~', t);
				for (const tag of t.tags) put(tag.toLowerCase(), tag, tag.toLowerCase(), t);
				break;
			case 'status':
				put(t.status.type, STATUS_NAMES[t.status.type], String(STATUS_ORDER.indexOf(t.status.type)), t);
				break;
		}
	}
	return [...map.entries()]
		.sort((a, b) => (a[1].order < b[1].order ? -1 : a[1].order > b[1].order ? 1 : 0))
		.map(([key, g]) => ({ key, label: g.label, ...(g.date ? { date: g.date } : {}), tasks: g.tasks }));
}

/** Runs a parsed query: filter, sort, limit, then group. Without `group by` the result is one group (key 'all', label ''); no match gives []. */
export function runQuery(query: Query, tasks: readonly Task[], today: string, m: MomentFn): TaskViewGroup[] {
	const r = resolver(today, m);
	let rows = tasks.filter((t) => query.filters.every((f) => matches(t, f, r)));
	rows = sortTasks(rows, query.sort);
	if (query.limit !== undefined) rows = rows.slice(0, query.limit);
	if (rows.length === 0) return [];
	return query.groupBy ? groupTasks(rows, query.groupBy) : [{ key: 'all', label: '', tasks: rows }];
}

/** Number of Tasks across groups. */
export function countTasks(groups: readonly TaskViewGroup[]): number {
	return groups.reduce((n, g) => n + g.tasks.length, 0);
}
