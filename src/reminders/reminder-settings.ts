// Pure: the Reminder settings shape, defaults and normalisation of saved data.
import { parseReminder } from '../tasks/fields';

export interface ReminderSettings {
	enabled: boolean;
	channels: { notice: boolean; desktop: boolean; ntfy: boolean };
	ntfy: { server: string; topic: string; token: string; horizonHours: number; priority: 1 | 2 | 3 | 4 | 5 };
	/** 'HH:mm', used for date-only anchors and lead time. */
	defaultTime: string;
	/** Remind specs applied to a Task with a Due date and no reminders of its own. */
	defaultRules: string[];
	leadTime: { enabled: boolean; focusHoursPerDay: number; bufferDays: number };
	/** Minutes between repeats after the due moment; the last step repeats. */
	/** maxDays: stop escalating a Task this many days after its due moment. */
	escalation: { enabled: boolean; steps: number[]; maxPerDay: number; maxDays: number };
	digest: { enabled: boolean; frequency: 'daily' | 'weekly'; time: string; weekday: number; weeksAhead: number };
	/** May wrap midnight. */
	quietHours: { enabled: boolean; start: string; end: string };
	catchUpHours: number;
}

export function defaultReminderSettings(): ReminderSettings {
	return {
		enabled: true,
		channels: { notice: true, desktop: true, ntfy: false },
		ntfy: { server: 'https://ntfy.sh', topic: '', token: '', horizonHours: 72, priority: 3 },
		defaultTime: '09:00',
		defaultRules: ['due-1d@09:00', 'due@09:00'],
		leadTime: { enabled: true, focusHoursPerDay: 4, bufferDays: 1 },
		escalation: { enabled: true, steps: [1440, 1440, 720, 720, 360], maxPerDay: 3, maxDays: 14 },
		digest: { enabled: true, frequency: 'daily', time: '08:00', weekday: 1, weeksAhead: 2 },
		quietHours: { enabled: true, start: '22:00', end: '07:00' },
		catchUpHours: 12,
	};
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
const str = (v: unknown, d: string): string => (typeof v === 'string' ? v : d);
const time = (v: unknown, d: string): string => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : d);
const num = (v: unknown, d: number, min: number, max: number, integer = false): number => {
	if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) return d;
	return integer ? Math.floor(v) : v;
};

/** Fills missing or invalid fields of saved data with defaults. */
export function normalizeReminderSettings(saved: unknown): ReminderSettings {
	const d = defaultReminderSettings();
	if (!isObj(saved)) return d;
	const ch = isObj(saved.channels) ? saved.channels : {};
	const nt = isObj(saved.ntfy) ? saved.ntfy : {};
	const lt = isObj(saved.leadTime) ? saved.leadTime : {};
	const es = isObj(saved.escalation) ? saved.escalation : {};
	const dg = isObj(saved.digest) ? saved.digest : {};
	const qh = isObj(saved.quietHours) ? saved.quietHours : {};
	const steps = Array.isArray(es.steps)
		? es.steps.filter((s): s is number => typeof s === 'number' && Number.isFinite(s) && s >= 1).map(Math.floor)
		: [];
	return {
		enabled: bool(saved.enabled, d.enabled),
		channels: {
			notice: bool(ch.notice, d.channels.notice),
			desktop: bool(ch.desktop, d.channels.desktop),
			ntfy: bool(ch.ntfy, d.channels.ntfy),
		},
		ntfy: {
			server: str(nt.server, d.ntfy.server).trim() || d.ntfy.server,
			topic: str(nt.topic, d.ntfy.topic).trim(),
			token: str(nt.token, d.ntfy.token).trim(),
			horizonHours: num(nt.horizonHours, d.ntfy.horizonHours, 1, 24 * 365, true),
			priority: num(nt.priority, d.ntfy.priority, 1, 5, true) as 1 | 2 | 3 | 4 | 5,
		},
		defaultTime: time(saved.defaultTime, d.defaultTime),
		defaultRules: Array.isArray(saved.defaultRules)
			? saved.defaultRules.filter((r): r is string => typeof r === 'string' && parseReminder(r) !== null)
			: d.defaultRules,
		leadTime: {
			enabled: bool(lt.enabled, d.leadTime.enabled),
			focusHoursPerDay: num(lt.focusHoursPerDay, d.leadTime.focusHoursPerDay, 0.25, 24),
			bufferDays: num(lt.bufferDays, d.leadTime.bufferDays, 0, 365, true),
		},
		escalation: {
			enabled: bool(es.enabled, d.escalation.enabled),
			steps: steps.length > 0 ? steps : d.escalation.steps,
			maxPerDay: num(es.maxPerDay, d.escalation.maxPerDay, 1, 48, true),
			maxDays: num(es.maxDays, d.escalation.maxDays, 1, 365, true),
		},
		digest: {
			enabled: bool(dg.enabled, d.digest.enabled),
			frequency: dg.frequency === 'weekly' || dg.frequency === 'daily' ? dg.frequency : d.digest.frequency,
			time: time(dg.time, d.digest.time),
			weekday: num(dg.weekday, d.digest.weekday, 0, 6, true),
			weeksAhead: num(dg.weeksAhead, d.digest.weeksAhead, 1, 4, true),
		},
		quietHours: {
			enabled: bool(qh.enabled, d.quietHours.enabled),
			start: time(qh.start, d.quietHours.start),
			end: time(qh.end, d.quietHours.end),
		},
		catchUpHours: num(saved.catchUpHours, d.catchUpHours, 0, 24 * 30),
	};
}
