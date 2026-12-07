// Pure: the Roadmap view's model. Which Tasks get a bar, where it starts and ends, how bars are grouped and sorted.
// No obsidian import; dates are 'YYYY-MM-DD' strings. Written for Yearplan.
import { isOpen, type Task } from '../tasks/task';
import { noteName } from './table-model';

export const ROADMAP_SCALES = ['Day', 'Week', 'Month'] as const;
export type RoadmapScale = (typeof ROADMAP_SCALES)[number];
export const ROADMAP_GROUPS = ['note', 'tag'] as const;
export type RoadmapGroup = (typeof ROADMAP_GROUPS)[number];

export function isRoadmapScale(v: unknown): v is RoadmapScale {
	return typeof v === 'string' && (ROADMAP_SCALES as readonly string[]).includes(v);
}
export function isRoadmapGroup(v: unknown): v is RoadmapGroup {
	return typeof v === 'string' && (ROADMAP_GROUPS as readonly string[]).includes(v);
}

export interface RoadmapBar {
	task: Task;
	/** First and last day of the bar, inclusive; `start <= end`. */
	start: string;
	end: string;
}

export interface RoadmapRows {
	/** Stable key of the group (path, or tag; '' for Tasks with no tag). */
	key: string;
	label: string;
	bars: RoadmapBar[];
}

/** The bar of an open Task: start (else scheduled) → due; one day when only one date exists; null when undated. */
export function roadmapBar(t: Task): RoadmapBar | null {
	if (!isOpen(t)) return null;
	const from = t.startDate ?? t.scheduledDate;
	const to = t.dueDate;
	if (from === null && to === null) return null;
	if (from === null) return { task: t, start: to as string, end: to as string };
	if (to === null || to < from) return { task: t, start: from, end: from };
	return { task: t, start: from, end: to };
}

/** The group a Task is under: its note, or its first tag ('No tag' when it has none). */
export function roadmapGroupOf(t: Task, by: RoadmapGroup): { key: string; label: string } {
	if (by === 'note') return { key: t.path, label: noteName(t.path) };
	const tag = t.tags[0];
	return tag ? { key: tag, label: tag } : { key: '', label: 'No tag' };
}

/** Bars grouped by note or tag (groups by label, 'No tag' last); inside a group by start, end, then description. */
export function roadmapRows(tasks: Task[], by: RoadmapGroup): RoadmapRows[] {
	const groups = new Map<string, RoadmapRows>();
	for (const t of tasks) {
		const bar = roadmapBar(t);
		if (!bar) continue;
		const g = roadmapGroupOf(t, by);
		const rows = groups.get(g.key) ?? { key: g.key, label: g.label, bars: [] };
		rows.bars.push(bar);
		groups.set(g.key, rows);
	}
	const out = [...groups.values()];
	for (const g of out) {
		g.bars.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.task.description.localeCompare(b.task.description));
	}
	return out.sort((a, b) => (a.key === '' ? 1 : b.key === '' ? -1 : a.label.localeCompare(b.label)));
}

/** Every bar in display order (the rows of the chart). */
export function roadmapOrder(rows: RoadmapRows[]): RoadmapBar[] {
	return rows.flatMap((g) => g.bars);
}
