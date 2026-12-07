// Pure: custom periods such as sprints: a name, a start date and a length in days, optionally repeating end to end.
// No `obsidian` import; dates are 'YYYY-MM-DD' strings. Written for Yearplan.
import { addDays, diffDays, isValidIsoDate } from '../tasks/dates';
import { isOpen, type Task } from '../tasks/task';
import { taskDay } from './calendar';

export interface CustomPeriodDef {
	name: string;
	/** First day of the first instance, 'YYYY-MM-DD'. */
	start: string;
	lengthDays: number;
	/** A repeating period starts again right after each instance ends; otherwise there is only the first. */
	repeat: boolean;
}

export interface PeriodInstance {
	name: string;
	/** 1-based: "Sprint 23". */
	index: number;
	/** 'YYYY-MM-DD', inclusive. */
	start: string;
	/** 'YYYY-MM-DD', inclusive. */
	end: string;
}

export const MAX_PERIOD_LENGTH = 366;

/** Saved definitions with bad entries dropped (no name, bad date, length not 1–366, duplicate name). */
export function normalizeCustomPeriods(saved: unknown): CustomPeriodDef[] {
	if (!Array.isArray(saved)) return [];
	const out: CustomPeriodDef[] = [];
	for (const raw of saved) {
		if (!raw || typeof raw !== 'object') continue;
		const r = raw as Record<string, unknown>;
		const name = typeof r.name === 'string' ? r.name.trim() : '';
		const length = typeof r.lengthDays === 'number' ? Math.floor(r.lengthDays) : NaN;
		if (!name || typeof r.start !== 'string' || !isValidIsoDate(r.start)) continue;
		if (!Number.isFinite(length) || length < 1 || length > MAX_PERIOD_LENGTH) continue;
		if (out.some((d) => d.name.toLowerCase() === name.toLowerCase())) continue;
		out.push({ name, start: r.start, lengthDays: length, repeat: r.repeat === true });
	}
	return out;
}

/** Instance `index` (1-based) of `def`, or null when it does not exist (index below 1, or past the first when not repeating). */
export function instanceAt(def: CustomPeriodDef, index: number): PeriodInstance | null {
	if (!Number.isInteger(index) || index < 1 || (!def.repeat && index > 1)) return null;
	const start = addDays(def.start, (index - 1) * def.lengthDays);
	return { name: def.name, index, start, end: addDays(start, def.lengthDays - 1) };
}

/** The instance holding `date`, or null before the start, or after the end when not repeating. */
export function currentPeriod(def: CustomPeriodDef, date: string): PeriodInstance | null {
	const since = diffDays(def.start, date);
	if (since < 0) return null;
	return instanceAt(def, Math.floor(since / def.lengthDays) + 1);
}

/** The instance before or after `inst`, or null at the edge (before the first, after the only one). */
export function stepPeriod(def: CustomPeriodDef, inst: PeriodInstance, dir: -1 | 1): PeriodInstance | null {
	return instanceAt(def, inst.index + dir);
}

/** Tasks falling in the instance, by `taskDay`; open ones only when `openOnly`. */
export function tasksInPeriod(tasks: Task[], inst: PeriodInstance, openOnly = false): Task[] {
	return tasks.filter((t) => {
		const day = taskDay(t);
		return day !== null && day >= inst.start && day <= inst.end && (!openOnly || isOpen(t));
	});
}

/** Tasks of the instance grouped by day, oldest day first. */
export function periodDayGroups(tasks: Task[], inst: PeriodInstance): { date: string; tasks: Task[] }[] {
	const by = new Map<string, Task[]>();
	for (const t of tasksInPeriod(tasks, inst)) {
		const day = taskDay(t) as string;
		const list = by.get(day);
		if (list) list.push(t);
		else by.set(day, [t]);
	}
	return [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, ts]) => ({ date, tasks: ts }));
}
