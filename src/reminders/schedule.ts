// Pure: works out Reminder moments from Tasks. Plain local-time Dates; `now` is always passed in.
import { formatEstimate, parseReminder } from '../tasks/fields';
import { isOpen, type Priority, type Reminder, type Task } from '../tasks/task';
import type { ReminderSettings } from './reminder-settings';

export type MomentKind = 'fixed' | 'relative' | 'lead' | 'escalation' | 'digest';

/** Which optional kinds of Reminder are on (from the feature switches). */
export interface ReminderParts {
	leadTime: boolean;
	escalation: boolean;
	digest: boolean;
}

export const ALL_PARTS: ReminderParts = { leadTime: true, escalation: true, digest: true };

export interface ReminderMoment {
	key: string;
	kind: MomentKind;
	at: Date;
	task: Task | null;
	title: string;
	body: string;
	priority: 1 | 2 | 3 | 4 | 5;
}

const MIN_MS = 60_000;
const DAY_MS = 86_400_000;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** FNV-1a 32-bit, base36. */
export function fnv1a36(text: string): string {
	let h = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) {
		h ^= text.charCodeAt(i);
		h = Math.imul(h, 0x01000193) >>> 0;
	}
	return h.toString(36);
}

/** Stable while the line moves inside its note. */
export function taskKey(task: Task): string {
	return fnv1a36(`${task.path}\n${task.description}`);
}

const p2 = (n: number): string => String(n).padStart(2, '0');
const stamp = (d: Date): string => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}${p2(d.getHours())}${p2(d.getMinutes())}`;
const dayKey = (d: Date): string => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const startOfDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDaysLocal = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());

function localAt(iso: string, hhmm: string): Date | null {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
	const t = /^(\d{2}):(\d{2})$/.exec(hhmm);
	if (!m || !t) return null;
	return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(t[1]), Number(t[2]));
}

function isoOf(d: Date): string {
	return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

function fmtDate(d: Date): string {
	return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

function fmtIso(iso: string): string {
	const d = localAt(iso, '00:00');
	return d ? fmtDate(d) : iso;
}

const cleanTitle = (t: Task): string => t.description.replace(/(^|\s)#[^\s#]+/g, '$1').replace(/\s+/g, ' ').trim() || t.description.trim();

function basePriority(task: Task, settings: ReminderSettings): 1 | 2 | 3 | 4 | 5 {
	const p: Priority = task.priority;
	return p === 'highest' || p === 'high' ? 4 : settings.ntfy.priority;
}

function minutesOfDay(hhmm: string): number {
	const [h, m] = hhmm.split(':').map(Number);
	return h * 60 + m;
}

/** Non-fixed moments inside the quiet window move to its end. */
export function applyQuietHours(at: Date, kind: MomentKind, quiet: ReminderSettings['quietHours']): Date {
	if (!quiet.enabled || kind === 'fixed') return at;
	const start = minutesOfDay(quiet.start);
	const end = minutesOfDay(quiet.end);
	if (start === end) return at;
	const m = at.getHours() * 60 + at.getMinutes();
	const wraps = start > end;
	const inside = wraps ? m >= start || m < end : m >= start && m < end;
	if (!inside) return at;
	const dayShift = wraps && m >= start ? 1 : 0;
	return new Date(at.getFullYear(), at.getMonth(), at.getDate() + dayShift, Math.floor(end / 60), end % 60);
}

function dueBody(task: Task, at: Date): string {
	if (task.dueDate) return task.dueDate === isoOf(at) ? 'Due today' : `Due ${fmtIso(task.dueDate)}`;
	if (task.scheduledDate) return task.scheduledDate === isoOf(at) ? 'Scheduled today' : `Scheduled ${fmtIso(task.scheduledDate)}`;
	return 'Reminder';
}

function relativeAt(r: Extract<Reminder, { kind: 'relative' }>, task: Task, defaultTime: string): Date | null {
	const date = r.anchor === 'due' ? task.dueDate : r.anchor === 'scheduled' ? task.scheduledDate : task.startDate;
	if (!date) return null;
	const base = localAt(date, r.atTime ?? defaultTime);
	return base ? new Date(base.getTime() + r.offsetMinutes * MIN_MS) : null;
}

function taskMoments(task: Task, s: ReminderSettings, lo: Date, to: Date, now: Date, parts: ReminderParts): ReminderMoment[] {
	const out: ReminderMoment[] = [];
	const tk = taskKey(task);
	const title = cleanTitle(task);
	const prio = basePriority(task, s);
	const times = new Set<number>();
	const push = (kind: MomentKind, idx: string | number, at: Date, body: string, priority: 1 | 2 | 3 | 4 | 5): void => {
		if (at < lo || at >= to) return;
		out.push({ key: `${tk}-${kind}-${idx}`, kind, at, task, title, body, priority });
	};

	const list: { r: Reminder; idx: string }[] = task.reminders.map((r, i) => ({ r, idx: String(i) }));
	if (task.reminders.length === 0 && task.dueDate) {
		s.defaultRules.forEach((spec, i) => {
			const r = parseReminder(spec);
			if (r) list.push({ r, idx: `d${i}` });
		});
	}
	for (const { r, idx } of list) {
		let at: Date | null;
		if (r.kind === 'fixed') {
			const [date, hhmm] = r.at.split(' ');
			at = localAt(date, hhmm);
		} else at = relativeAt(r, task, s.defaultTime);
		if (!at) continue;
		times.add(at.getTime());
		push(r.kind, idx, at, dueBody(task, at), prio);
	}

	if (parts.leadTime && task.estimateMinutes && task.dueDate) {
		const days = Math.ceil(task.estimateMinutes / 60 / s.leadTime.focusHoursPerDay) + s.leadTime.bufferDays;
		const due = localAt(task.dueDate, s.defaultTime);
		if (due) {
			const at = addDaysLocal(due, -days);
			if (!times.has(at.getTime())) {
				push('lead', 0, at, `Start now: about ${formatEstimate(task.estimateMinutes)} of work, due ${fmtIso(task.dueDate)}`, prio);
			}
		}
	}

	if (parts.escalation && task.dueDate) {
		const due = localAt(task.dueDate, s.defaultTime);
		if (due && due.getTime() < now.getTime()) {
			const perDay = new Map<string, number>();
			let t = due.getTime();
			const stop = Math.min(to.getTime(), due.getTime() + s.escalation.maxDays * DAY_MS);
			for (let i = 0; t < stop && i < 2000; i++) {
				t += Math.max(1, s.escalation.steps[Math.min(i, s.escalation.steps.length - 1)]) * MIN_MS;
				if (t > stop) break;
				const at = new Date(t);
				const dk = dayKey(at);
				const n = perDay.get(dk) ?? 0;
				if (n >= s.escalation.maxPerDay) continue;
				perDay.set(dk, n + 1);
				const late = t - due.getTime() >= 3 * DAY_MS;
				push('escalation', i, at, `Overdue since ${fmtIso(task.dueDate)}`, late ? 5 : 4);
			}
		}
	}
	return out;
}

/** The digest for the moment `at`: open Tasks due or scheduled in the next weeks; null when nothing is coming. */
export function buildDigest(tasks: Task[], s: ReminderSettings, at: Date): ReminderMoment | null {
	const from = startOfDay(at);
	const until = addDaysLocal(from, s.digest.weeksAhead * 7);
	const items: { iso: string; text: string }[] = [];
	for (const t of tasks) {
		if (!isOpen(t)) continue;
		const dates = [t.dueDate, t.scheduledDate]
			.filter((x): x is string => x !== null)
			.filter((iso) => {
				const d = localAt(iso, '00:00');
				return d !== null && d >= from && d < until;
			})
			.sort();
		if (dates.length > 0) items.push({ iso: dates[0], text: `${fmtIso(dates[0])} · ${cleanTitle(t)}` });
	}
	if (items.length === 0) return null;
	items.sort((a, b) => (a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0));
	const lines = items.slice(0, 10).map((i) => i.text);
	if (items.length > 10) lines.push(`… and ${items.length - 10} more`);
	return {
		key: `digest-${stamp(at)}`,
		kind: 'digest',
		at,
		task: null,
		title: `Upcoming: ${items.length} ${items.length === 1 ? 'task' : 'tasks'}`,
		body: lines.join('\n'),
		priority: 3,
	};
}

function digestMoments(tasks: Task[], s: ReminderSettings, lo: Date, to: Date): ReminderMoment[] {
	const out: ReminderMoment[] = [];
	const [h, m] = s.digest.time.split(':').map(Number);
	for (let day = startOfDay(lo); day < to; day = addDaysLocal(day, 1)) {
		if (s.digest.frequency === 'weekly' && day.getDay() !== s.digest.weekday) continue;
		const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
		if (at < lo || at >= to) continue;
		const d = buildDigest(tasks, s, at);
		if (d) out.push(d);
	}
	return out;
}

/** All moments with from <= at < to for open Tasks (plus the digest), sorted by time. */
export function reminderMoments(
	tasks: Task[],
	settings: ReminderSettings,
	from: Date,
	to: Date,
	now: Date,
	parts: ReminderParts = ALL_PARTS,
): ReminderMoment[] {
	// Quiet hours only move moments later, so look back a day before shifting.
	const lo = new Date(from.getTime() - DAY_MS);
	const raw: ReminderMoment[] = [];
	for (const t of tasks) if (isOpen(t)) raw.push(...taskMoments(t, settings, lo, to, now, parts));
	if (parts.digest) raw.push(...digestMoments(tasks, settings, lo, to));
	const seen = new Set<string>();
	const out: ReminderMoment[] = [];
	for (const m of raw) {
		const at = applyQuietHours(m.at, m.kind, settings.quietHours);
		if (at < from || at >= to || seen.has(m.key)) continue;
		seen.add(m.key);
		out.push({ ...m, at });
	}
	return out.sort((a, b) => a.at.getTime() - b.at.getTime() || (a.key < b.key ? -1 : 1));
}

/** Moments with max(lastRun, now - window) < at <= now. Null lastRun gives none. */
export function catchUp(moments: ReminderMoment[], lastRun: Date | null, now: Date, windowHours: number): ReminderMoment[] {
	if (!lastRun) return [];
	const floor = Math.max(lastRun.getTime(), now.getTime() - windowHours * 3_600_000);
	return moments.filter((m) => m.at.getTime() > floor && m.at.getTime() <= now.getTime());
}
