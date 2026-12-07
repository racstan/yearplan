// Adapted from obsidian-tasks (https://github.com/obsidian-tasks-group/obsidian-tasks), MIT License.
// Copyright (c) 2021 Clare Macrae, Ilyas Landikov and Martin Schenck
import { isValidIsoDate } from './dates';
import { isValidClock, parseEstimate, parseReminder } from './fields';
import { parseRecurrenceText } from './recurrence-rule';
import { statusFromSymbol, type Priority, type Reminder, type Task } from './task';

const TASK_LINE = /^([\s\t>]*)([-*+]|[0-9]+[.)]) +\[(.)\] *(.*)$/u;
const BLOCK_LINK = / (\^[a-zA-Z0-9-]+)$/u;
const HASH_TAGS = /(^|\s)#[^ !@#$%^&*(),.?":{}|<>]+/g;
const HASH_TAGS_FROM_END = new RegExp(HASH_TAGS.source + '$');
const ID = '[a-zA-Z0-9-_]+';
const ID_SEQUENCE = `${ID}( *, *${ID} *)*`;
const DATE = '(\\d{4}-\\d{2}-\\d{2})';
const NON_CLOSING = '[^\\]\\)]+';
const GOAL_VALUE = '(?:\\[\\[[^\\]]*\\]\\]|[^\\[\\]()])+';

/** Matches a Dataview inline field `[key:: value]` or `(key:: value)` at the end of the text. */
function inlineField(key: string, value: string): RegExp {
	return new RegExp(`(?:\\[${key}:: *(${value}) *\\]|\\(${key}:: *(${value}) *\\))(?: *,)?$`);
}

/** Matches an emoji signifier (with optional variation selector) and value at the end of the text. */
function emojiField(symbols: string, value: string): RegExp {
	return new RegExp(`${symbols}️?${value ? ` *${value}` : ''}$`);
}

const PRIORITY_EMOJI: Record<string, Priority> = {
	'🔺': 'highest',
	'⏫': 'high',
	'🔼': 'medium',
	'🔽': 'low',
	'⏬': 'lowest',
};
const PRIORITY_RES = [emojiField('(🔺|⏫|🔼|🔽|⏬)', ''), inlineField('priority', '(?:highest|high|medium|low|lowest)')];

type DateKey = 'startDate' | 'createdDate' | 'scheduledDate' | 'dueDate' | 'doneDate' | 'cancelledDate';
const DATE_FIELDS: { key: DateKey; res: RegExp[] }[] = [
	{ key: 'doneDate', res: [emojiField('✅', DATE), inlineField('completion', '\\d{4}-\\d{2}-\\d{2}')] },
	{ key: 'cancelledDate', res: [emojiField('❌', DATE), inlineField('cancelled', '\\d{4}-\\d{2}-\\d{2}')] },
	{ key: 'dueDate', res: [emojiField('(?:📅|📆|🗓)', DATE), inlineField('due', '\\d{4}-\\d{2}-\\d{2}')] },
	{ key: 'scheduledDate', res: [emojiField('(?:⏳|⌛)', DATE), inlineField('scheduled', '\\d{4}-\\d{2}-\\d{2}')] },
	{ key: 'startDate', res: [emojiField('🛫', DATE), inlineField('start', '\\d{4}-\\d{2}-\\d{2}')] },
	{ key: 'createdDate', res: [emojiField('➕', DATE), inlineField('created', '\\d{4}-\\d{2}-\\d{2}')] },
];
const RECURRENCE_RES = [emojiField('🔁', '([a-zA-Z0-9, !]+)'), inlineField('repeat', '[a-zA-Z0-9, !]+')];
const ID_RES = [emojiField('🆔', `(${ID})`), inlineField('id', ID)];
const DEPENDS_RES = [emojiField('⛔', `(${ID_SEQUENCE})`), inlineField('dependsOn', ID_SEQUENCE)];
const ESTIMATE_RES = [inlineField('estimate', NON_CLOSING)];
const SPENT_RES = [inlineField('spent', NON_CLOSING)];
const CLOCK_RES = [inlineField('clock', '\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}')];
const REMIND_RES = [inlineField('remind', NON_CLOSING)];
const PINNED_RES = [inlineField('pinned', 'true')];
const GOAL_RES = [inlineField('goal', GOAL_VALUE)];

interface State {
	text: string;
}

/** Tries each regex in turn; the first match `accept` takes is cut off the end of the text. */
function extract(state: State, regexes: RegExp[], accept: (value: string, whole: string) => boolean): boolean {
	for (const re of regexes) {
		const m = re.exec(state.text);
		if (!m) continue;
		const value = m.slice(1).find((g) => g !== undefined) ?? '';
		if (!accept(value, m[0])) continue;
		state.text = state.text.slice(0, m.index).trimEnd();
		return true;
	}
	return false;
}

export function extractTags(description: string): string[] {
	return (description.match(HASH_TAGS) ?? []).map((t) => t.trim());
}

export interface ParseLocation {
	path: string;
	/** 0-based. */
	lineNumber: number;
	sectionHeading?: string | null;
}

/**
 * Parses one Markdown line as a Task (Tasks emoji or Dataview format, plus yearplan's fields);
 * null when the line is not a checkbox list item. Text that is not a known field stays in the description.
 */
export function parseTaskLine(line: string, location: ParseLocation): Task | null {
	const m = TASK_LINE.exec(line);
	if (!m) return null;
	let text = m[4].trimEnd();
	let blockLink: string | null = null;
	const bl = BLOCK_LINK.exec(text);
	if (bl) {
		blockLink = bl[1];
		text = text.slice(0, bl.index).trimEnd();
	}

	const task: Task = {
		path: location.path,
		lineNumber: location.lineNumber,
		sectionHeading: location.sectionHeading ?? null,
		indentation: m[1],
		listMarker: m[2],
		status: statusFromSymbol(m[3]),
		description: '',
		priority: 'none',
		createdDate: null,
		startDate: null,
		scheduledDate: null,
		dueDate: null,
		doneDate: null,
		cancelledDate: null,
		recurrence: null,
		id: '',
		dependsOn: [],
		blockLink,
		tags: [],
		estimateMinutes: null,
		clockStart: null,
		spentMinutes: null,
		reminders: [],
		goal: null,
		pinned: false,
		originalMarkdown: line,
	};

	// Peel known fields off the end in any order, like Tasks does; tags met in between are put back afterwards.
	const state: State = { text };
	let trailingTags = '';
	const seen = new Set<string>();
	const once = (name: string, regexes: RegExp[], accept: (v: string) => boolean): boolean => {
		if (seen.has(name)) return false;
		const hit = extract(state, regexes, accept);
		if (hit) seen.add(name);
		return hit;
	};
	let matched = true;
	for (let runs = 0; matched && runs <= 40; runs++) {
		matched = false;
		const hits: boolean[] = [];
		hits.push(
			once('priority', PRIORITY_RES, (v) => {
				task.priority = PRIORITY_EMOJI[v] ?? (v as Priority);
				return true;
			}),
		);
		for (const f of DATE_FIELDS) {
			hits.push(
				once(f.key, f.res, (v) => {
					if (!isValidIsoDate(v)) return false;
					task[f.key] = v;
					return true;
				}),
			);
		}
		hits.push(
			once('recurrence', RECURRENCE_RES, (v) => {
				const r = parseRecurrenceText(v);
				if (!r) return false;
				task.recurrence = r;
				return true;
			}),
		);
		hits.push(
			extract(state, [HASH_TAGS_FROM_END], (_v, whole) => {
				const v = whole;
				trailingTags = trailingTags ? `${v.trim()} ${trailingTags}` : v.trim();
				return true;
			}),
		);
		hits.push(
			once('id', ID_RES, (v) => {
				task.id = v.trim();
				return true;
			}),
		);
		hits.push(
			once('dependsOn', DEPENDS_RES, (v) => {
				task.dependsOn = v
					.replace(/ /g, '')
					.split(',')
					.filter((x) => x !== '');
				return true;
			}),
		);
		hits.push(
			once('estimate', ESTIMATE_RES, (v) => {
				const minutes = parseEstimate(v);
				if (minutes === null) return false;
				task.estimateMinutes = minutes;
				return true;
			}),
		);
		hits.push(
			once('spent', SPENT_RES, (v) => {
				const minutes = parseEstimate(v);
				if (minutes === null) return false;
				task.spentMinutes = minutes;
				return true;
			}),
		);
		hits.push(
			once('clock', CLOCK_RES, (v) => {
				if (!isValidClock(v)) return false;
				task.clockStart = v;
				return true;
			}),
		);
		hits.push(
			once('pinned', PINNED_RES, () => {
				task.pinned = true;
				return true;
			}),
		);
		hits.push(
			once('goal', GOAL_RES, (v) => {
				if (v.trim() === '') return false;
				task.goal = v.trim();
				return true;
			}),
		);
		// Reminders repeat, so they are not limited to one.
		let reminder: Reminder | null = null;
		hits.push(
			extract(state, REMIND_RES, (v) => {
				reminder = parseReminder(v);
				return reminder !== null;
			}),
		);
		if (reminder) task.reminders.unshift(reminder);
		matched = hits.some(Boolean);
	}
	if (trailingTags) state.text += (state.text ? ' ' : '') + trailingTags;
	task.description = state.text;
	task.tags = extractTags(state.text);
	return task;
}

const HEADING = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** All tasks in a Markdown file; frontmatter and fenced code blocks are skipped, and the nearest heading above is tracked. */
export function parseTasksInFile(markdown: string, path: string): Task[] {
	const lines = markdown.split(/\r?\n/);
	const tasks: Task[] = [];
	let i = 0;
	if (lines[0]?.trimEnd() === '---') {
		const end = lines.findIndex((l, idx) => idx > 0 && /^(---|\.\.\.)\s*$/.test(l));
		if (end > 0) i = end + 1;
	}
	let fence: { char: string; length: number } | null = null;
	let heading: string | null = null;
	for (; i < lines.length; i++) {
		const line = lines[i];
		const f = FENCE.exec(line);
		if (fence) {
			if (f && f[1][0] === fence.char && f[1].length >= fence.length && line.trim() === f[1]) fence = null;
			continue;
		}
		if (f) {
			fence = { char: f[1][0], length: f[1].length };
			continue;
		}
		const h = HEADING.exec(line);
		if (h) {
			heading = h[2];
			continue;
		}
		const task = parseTaskLine(line, { path, lineNumber: i, sectionHeading: heading });
		if (task) tasks.push(task);
	}
	return tasks;
}
