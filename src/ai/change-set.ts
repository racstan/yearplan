// Pure: the Change set the AI proposes. Each Task the AI sees gets a short ref (t1, t2…); the AI's reply is a JSON
// object { summary, changes } that is read here into checked changes, and each approved change becomes edits of note
// text. Nothing is written until the user approves (see approval-modal.ts). No `obsidian` import.
import { PERIOD_NAMES, PERIODS, type Period } from '../journal/period';
import { appendLine, replaceTaskLine } from '../views/line-edit';
import { formatEstimate, parseEstimate } from '../tasks/fields';
import { parseTaskLine } from '../tasks/parse';
import { completeTask } from '../tasks/recurrence';
import { serializeTask } from '../tasks/serialize';
import type { Priority, Task } from '../tasks/task';

export const PRIORITIES: readonly Priority[] = ['highest', 'high', 'medium', 'none', 'low', 'lowest'];

/** Fields the AI may set on a new or existing Task; a date of null clears it. */
export interface TaskFields {
	text?: string;
	start?: string | null;
	scheduled?: string | null;
	due?: string | null;
	/** Minutes; null clears the Effort estimate. */
	estimate?: number | null;
	priority?: Priority;
}

export type Change =
	| { kind: 'create'; fields: TaskFields & { text: string }; note: string | null }
	| { kind: 'update'; ref: string; fields: TaskFields }
	| { kind: 'complete'; ref: string }
	| { kind: 'delete'; ref: string }
	| { kind: 'move'; ref: string; note: string }
	| { kind: 'journal'; period: Period; date: string; text: string };

export type ChangeKind = Change['kind'];

export interface ChangeSet {
	summary: string;
	changes: Change[];
	/** Parts of the reply that could not be used, in plain words. */
	errors: string[];
}

/** The Tasks shown to the AI by ref, in order. */
export type TaskRefs = Map<string, Task>;

export function taskRefs(tasks: readonly Task[]): TaskRefs {
	return new Map(tasks.map((t, i) => [`t${i + 1}`, t]));
}

/* ---------------- Reading the reply ---------------- */

/** Index just past the bracket that closes the one at `start`, or -1 (string-aware). From AI Scheduler's util.ts. */
function matchingBracketEnd(text: string, start: number): number {
	let depth = 0;
	let inString = false;
	for (let i = start; i < text.length; i++) {
		const ch = text[i];
		if (inString) {
			if (ch === '\\') i++;
			else if (ch === '"') inString = false;
		} else if (ch === '"') inString = true;
		else if (ch === '[' || ch === '{') depth++;
		else if (ch === ']' || ch === '}') {
			depth--;
			if (depth === 0) return i + 1;
		}
	}
	return -1;
}

function firstJsonObject(text: string): Record<string, unknown> | null {
	for (let start = text.indexOf('{'); start >= 0; start = text.indexOf('{', start + 1)) {
		const end = matchingBracketEnd(text, start);
		if (end < 0) continue;
		try {
			const parsed = JSON.parse(text.slice(start, end)) as unknown;
			if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
		} catch {
			/* not JSON; try the next brace */
		}
	}
	return null;
}

/** The `{ summary, changes }` object in a reply: a ```json block first, else the first JSON object in the text. */
export function extractChangeJson(reply: string): Record<string, unknown> | null {
	const fence = /```(?:json)?\s*([\s\S]*?)```/gi;
	let m: RegExpExecArray | null;
	while ((m = fence.exec(reply)) !== null) {
		const obj = firstJsonObject(m[1]);
		if (obj && Array.isArray(obj.changes)) return obj;
	}
	const obj = firstJsonObject(reply);
	return obj && Array.isArray(obj.changes) ? obj : null;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function isDay(v: unknown): v is string {
	if (typeof v !== 'string' || !DAY.test(v)) return false;
	const d = new Date(`${v}T00:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** A vault note path for a Task or move: '.md' added, null for anything outside the vault or in a hidden folder. */
export function notePath(raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	let path = raw.trim().replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/{2,}/g, '/');
	if (!path || /^[a-z]:/i.test(path)) return null;
	if (path.split('/').some((part) => !part.trim() || part.startsWith('.'))) return null;
	if (!/\.md$/i.test(path)) path = `${path}.md`;
	return path;
}

/** A value from the reply as text, for error messages. */
const shown = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v) ?? String(v));

/** One line of Task text: newlines and checkbox markers taken out. */
function oneLine(v: unknown): string {
	return typeof v === 'string' ? v.replace(/\s*[\r\n]+\s*/g, ' ').replace(/^[-*+]\s+\[.\]\s*/, '').trim() : '';
}

/** Reads the task fields of one change; `problem` is set when one is unusable. */
function readFields(raw: Record<string, unknown>): { fields: TaskFields; problem: string | null } {
	const fields: TaskFields = {};
	if ('text' in raw) {
		const text = oneLine(raw.text);
		if (!text) return { fields, problem: 'empty text' };
		fields.text = text;
	}
	for (const key of ['start', 'scheduled', 'due'] as const) {
		if (!(key in raw)) continue;
		const v = raw[key];
		if (v === null || v === '') fields[key] = null;
		else if (isDay(v)) fields[key] = v;
		else return { fields, problem: `${key} date "${shown(v)}" is not a YYYY-MM-DD date` };
	}
	if ('estimate' in raw) {
		const v = raw.estimate;
		const minutes = v === null || v === '' ? null : typeof v === 'number' ? Math.round(v) : typeof v === 'string' ? parseEstimate(v) : NaN;
		if (minutes !== null && (!Number.isFinite(minutes) || minutes <= 0)) return { fields, problem: `estimate "${shown(v)}" is not like 90m or 1h30m` };
		fields.estimate = minutes;
	}
	if ('priority' in raw) {
		const v = typeof raw.priority === 'string' ? raw.priority.toLowerCase() : raw.priority;
		if (!PRIORITIES.includes(v as Priority)) return { fields, problem: `priority "${shown(raw.priority)}" is unknown` };
		fields.priority = v as Priority;
	}
	return { fields, problem: null };
}

/**
 * Reads the AI's reply into a Change set. Changes that name an unknown Task, have bad fields or touch a Task an earlier
 * change already touches are left out and listed in `errors`.
 */
export function parseChangeSet(reply: string, refs: TaskRefs): ChangeSet {
	const obj = extractChangeJson(reply);
	if (!obj) return { summary: reply.trim(), changes: [], errors: ['The reply has no list of changes.'] };
	const summary = typeof obj.summary === 'string' ? obj.summary.trim() : '';
	const changes: Change[] = [];
	const errors: string[] = [];
	const touched = new Set<string>();
	(obj.changes as unknown[]).forEach((item, i) => {
		const n = i + 1;
		const fail = (why: string) => errors.push(`Change ${n}: ${why}.`);
		if (!item || typeof item !== 'object' || Array.isArray(item)) return fail('not an object');
		const raw = item as Record<string, unknown>;
		const kind = raw.kind ?? raw.type;
		const ref = typeof raw.ref === 'string' ? raw.ref.trim() : '';
		const needsRef = kind === 'update' || kind === 'complete' || kind === 'delete' || kind === 'move';
		if (needsRef) {
			if (!refs.has(ref)) return fail(`no task "${ref || shown(raw.ref)}"`);
			if (touched.has(ref)) return fail(`task ${ref} is already changed by an earlier change`);
		}
		switch (kind) {
			case 'create': {
				const { fields, problem } = readFields(raw);
				if (problem) return fail(problem);
				if (!fields.text) return fail('a new task needs text');
				const note = raw.note === undefined || raw.note === null || raw.note === '' ? null : notePath(raw.note);
				if (raw.note && !note) return fail(`note "${shown(raw.note)}" is not a note path in the vault`);
				changes.push({ kind, fields: { ...fields, text: fields.text }, note });
				return;
			}
			case 'update': {
				const { fields, problem } = readFields(raw);
				if (problem) return fail(problem);
				if (Object.keys(fields).length === 0) return fail('nothing to change');
				changes.push({ kind, ref, fields });
				break;
			}
			case 'complete':
			case 'delete':
				changes.push({ kind, ref });
				break;
			case 'move': {
				const note = notePath(raw.note);
				if (!note) return fail('a move needs a note path in the vault');
				if (note === refs.get(ref)?.path) return fail('the task is already in that note');
				changes.push({ kind, ref, note });
				break;
			}
			case 'journal': {
				const period = raw.period ?? 'day';
				if (!PERIODS.includes(period as Period)) return fail(`period "${shown(period)}" is unknown`);
				if (!isDay(raw.date)) return fail('a journal entry needs a YYYY-MM-DD date');
				const text = typeof raw.text === 'string' ? raw.text.trim() : '';
				if (!text) return fail('empty journal entry');
				changes.push({ kind, period: period as Period, date: raw.date, text });
				return;
			}
			default:
				return fail(`unknown kind "${shown(kind)}"`);
		}
		touched.add(ref);
	});
	return { summary, changes, errors };
}

/* ---------------- Showing and applying ---------------- */

/** The Task after an update's fields. */
export function updatedTask(task: Task, fields: TaskFields): Task {
	const next: Task = { ...task };
	if (fields.text !== undefined) next.description = fields.text;
	if (fields.start !== undefined) next.startDate = fields.start;
	if (fields.scheduled !== undefined) next.scheduledDate = fields.scheduled;
	if (fields.due !== undefined) next.dueDate = fields.due;
	if (fields.estimate !== undefined) next.estimateMinutes = fields.estimate;
	if (fields.priority !== undefined) next.priority = fields.priority;
	return next;
}

/** The Markdown line of a new Task. Fields typed into the text by the AI are kept. */
export function createLine(fields: TaskFields & { text: string }): string {
	const task = parseTaskLine(`- [ ] ${fields.text}`, { path: '', lineNumber: 0 });
	if (!task) return `- [ ] ${fields.text}`;
	return serializeTask(updatedTask(task, { ...fields, text: undefined }));
}

/** Where a new Task goes when the AI names no note: the Daily note of its scheduled, due or start date, else today. */
export function createDay(fields: TaskFields, today: string): string {
	return fields.scheduled ?? fields.due ?? fields.start ?? today;
}

export const KIND_LABELS: Record<ChangeKind, string> = {
	create: 'New task',
	update: 'Change task',
	complete: 'Complete task',
	delete: 'Delete task',
	move: 'Move task',
	journal: 'Journal entry',
};

/** What a change does, for the Approval window: a title, the lines before and after, and where. */
export interface ChangePreview {
	title: string;
	before: string[];
	after: string[];
	where: string;
}

export function previewChange(change: Change, refs: TaskRefs, today: string): ChangePreview {
	const title = KIND_LABELS[change.kind];
	switch (change.kind) {
		case 'create':
			return { title, before: [], after: [createLine(change.fields)], where: change.note ?? `Daily note for ${createDay(change.fields, today)}` };
		case 'journal':
			return { title, before: [], after: change.text.split(/\r?\n/), where: `${PERIOD_NAMES[change.period]} note for ${change.date}` };
		default: {
			const task = refs.get(change.ref);
			if (!task) return { title, before: [], after: [], where: '' };
			const before = [task.originalMarkdown.trim()];
			const where = task.path;
			if (change.kind === 'update') return { title, before, after: [serializeTask(updatedTask(task, change.fields)).trim()], where };
			if (change.kind === 'complete') return { title, before, after: completeTask({ ...task, indentation: '' }, today), where };
			if (change.kind === 'delete') return { title, before, after: [], where };
			return { title, before, after: [before[0]], where: `${task.path} → ${change.note}` };
		}
	}
}

/** One edit of one note's text. */
export type NoteEdit = { path: string; kind: 'replace'; task: Task; lines: string[] } | { path: string; kind: 'append'; lines: string[] };

/**
 * The edits an approved change makes. `target` is the note a create or journal entry is written to (resolved by the
 * caller: a named note, a Daily note or a Periodic note).
 */
export function changeEdits(change: Change, refs: TaskRefs, today: string, target: string | null): NoteEdit[] {
	switch (change.kind) {
		case 'create':
			return target ? [{ path: target, kind: 'append', lines: [createLine(change.fields)] }] : [];
		case 'journal':
			return target ? [{ path: target, kind: 'append', lines: change.text.split(/\r?\n/) }] : [];
		default: {
			const task = refs.get(change.ref);
			if (!task) return [];
			const replace = (lines: string[]): NoteEdit => ({ path: task.path, kind: 'replace', task, lines });
			if (change.kind === 'update') return [replace([serializeTask(updatedTask(task, change.fields))])];
			if (change.kind === 'complete') return [replace(completeTask(task, today))];
			if (change.kind === 'delete') return [replace([])];
			const line = serializeTask({ ...task, indentation: '' });
			return [replace([]), { path: change.note, kind: 'append', lines: [line] }];
		}
	}
}

/**
 * A note's text after its edits. Replacements go bottom-up so earlier line numbers stay right; each is guarded by the
 * line as read, and one whose line changed is counted in `failed` and skipped. Appends go last, in order.
 */
export function applyNoteEdits(data: string, edits: readonly NoteEdit[]): { data: string; failed: number } {
	let out = data;
	let failed = 0;
	const replaces = edits.filter((e): e is Extract<NoteEdit, { kind: 'replace' }> => e.kind === 'replace').sort((a, b) => b.task.lineNumber - a.task.lineNumber);
	for (const e of replaces) {
		const next = replaceTaskLine(out, e.task, e.lines);
		if (next === null) failed++;
		else out = next;
	}
	for (const e of edits) if (e.kind === 'append') for (const line of e.lines) out = appendLine(out, line);
	return { data: out, failed };
}

/** Effort estimate in the form the prompt shows. */
export const estimateText = (minutes: number | null): string => (minutes === null ? '' : formatEstimate(minutes));
