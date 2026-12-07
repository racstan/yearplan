// yearplan's own inline fields: [estimate:: …], [remind:: …], [goal:: …]. Not from Tasks.
import type { Reminder, ReminderAnchor } from './task';
import { isValidIsoDate } from './dates';

/** '90m', '3h', '1h30m', '1h 30m', '1.5h' → minutes; null when malformed. */
export function parseEstimate(text: string): number | null {
	const m = /^(?:(\d+(?:\.\d+)?)h)?\s*(?:(\d+)m)?$/.exec(text.trim());
	if (!m || (m[1] === undefined && m[2] === undefined)) return null;
	return Math.round(Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0));
}

export function formatEstimate(minutes: number): string {
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	if (h === 0) return `${m}m`;
	return m === 0 ? `${h}h` : `${h}h${m}m`;
}

/** 'YYYY-MM-DDTHH:mm' with a real date and time (the `[clock:: …]` value). */
export function isValidClock(text: string): boolean {
	const m = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d$/.exec(text);
	return m !== null && isValidIsoDate(m[1]);
}

const UNIT_MINUTES = { m: 1, h: 60, d: 1440, w: 10080 } as const;

/** 'YYYY-MM-DD HH:mm' or '<due|scheduled|start>[-|+<n><m|h|d|w>][@HH:mm]'. */
export function parseReminder(text: string): Reminder | null {
	const spec = text.trim();
	const fixed = /^(\d{4}-\d{2}-\d{2}) ([01]\d|2[0-3]):([0-5]\d)$/.exec(spec);
	if (fixed) return isValidIsoDate(fixed[1]) ? { kind: 'fixed', at: spec } : null;
	const rel = /^(due|scheduled|start)(?:([+-])(\d+)([mhdw]))?(?:@(([01]\d|2[0-3]):[0-5]\d))?$/.exec(spec);
	if (!rel) return null;
	const sign = rel[2] === '+' ? 1 : -1;
	const offsetMinutes =
		rel[3] === undefined ? 0 : sign * Number(rel[3]) * UNIT_MINUTES[rel[4] as keyof typeof UNIT_MINUTES];
	const reminder: Reminder = { kind: 'relative', anchor: rel[1] as ReminderAnchor, offsetMinutes };
	if (rel[5] !== undefined) reminder.atTime = rel[5];
	return reminder;
}

export function formatReminder(r: Reminder): string {
	if (r.kind === 'fixed') return r.at;
	let offset = '';
	if (r.offsetMinutes !== 0) {
		const abs = Math.abs(r.offsetMinutes);
		const unit = abs % 10080 === 0 ? 'w' : abs % 1440 === 0 ? 'd' : abs % 60 === 0 ? 'h' : 'm';
		offset = `${r.offsetMinutes < 0 ? '-' : '+'}${abs / UNIT_MINUTES[unit]}${unit}`;
	}
	return `${r.anchor}${offset}${r.atTime ? `@${r.atTime}` : ''}`;
}
