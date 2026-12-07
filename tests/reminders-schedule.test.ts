import { describe, expect, it } from 'vitest';
import { defaultReminderSettings, normalizeReminderSettings, type ReminderSettings } from '../src/reminders/reminder-settings';
import { ALL_PARTS, applyQuietHours, catchUp, reminderMoments, taskKey, type ReminderParts } from '../src/reminders/schedule';
import { parseTasksInFile } from '../src/tasks/parse';

// 2026-10-12 is a Monday.
const at = (s: string): Date => {
	const [d, t = '00:00'] = s.split(' ');
	const [y, mo, da] = d.split('-').map(Number);
	const [h, mi] = t.split(':').map(Number);
	return new Date(y, mo - 1, da, h, mi);
};
const parse = (...lines: string[]) => parseTasksInFile(lines.join('\n'), 'n.md');
const NOW = at('2026-10-12 10:00');

/** Quiet hours and digest off, so each test turns on only what it checks. */
function S(over: Partial<ReminderSettings> = {}): ReminderSettings {
	const d = defaultReminderSettings();
	return {
		...d,
		quietHours: { ...d.quietHours, enabled: false },
		...over,
	};
}
/** The digest is off unless a test turns it on. */
const run = (tasks: ReturnType<typeof parse>, s: ReminderSettings, from: string, to: string, now = NOW, parts: Partial<ReminderParts> = {}) =>
	reminderMoments(tasks, s, at(from), at(to), now, { ...ALL_PARTS, digest: false, ...parts });
const times = (ms: { at: Date }[]) => ms.map((m) => m.at.getTime());

describe('settings', () => {
	it('fills defaults and rejects invalid fields', () => {
		expect(normalizeReminderSettings(null)).toEqual(defaultReminderSettings());
		const n = normalizeReminderSettings({
			defaultTime: '25:00',
			digest: { weeksAhead: 9, frequency: 'weekly' },
			escalation: { steps: [] },
			defaultRules: ['due-1d', 'nonsense'],
			ntfy: { topic: ' abc ', priority: 9 },
		});
		expect(n.defaultTime).toBe('09:00');
		expect(n.digest.weeksAhead).toBe(2);
		expect(n.digest.frequency).toBe('weekly');
		expect(n.escalation.steps).toEqual(defaultReminderSettings().escalation.steps);
		expect(n.defaultRules).toEqual(['due-1d']);
		expect(n.ntfy.topic).toBe('abc');
		expect(n.ntfy.priority).toBe(3);
	});
});

describe('fixed and relative reminders', () => {
	it('fires a fixed reminder at its time', () => {
		const m = run(parse('- [ ] A [remind:: 2026-10-14 15:30]'), S(), '2026-10-12', '2026-10-20');
		expect(m).toHaveLength(1);
		expect(m[0].kind).toBe('fixed');
		expect(m[0].at).toEqual(at('2026-10-14 15:30'));
		expect(m[0].title).toBe('A');
	});
	it('applies an offset before the anchor with an explicit time', () => {
		const m = run(parse('- [ ] A 📅 2026-10-16 [remind:: due-1d@08:30]'), S(), '2026-10-12', '2026-10-20');
		expect(m.map((x) => x.at)).toEqual([at('2026-10-15 08:30')]);
		expect(m[0].kind).toBe('relative');
		expect(m[0].body).toBe('Due Fri 16 Oct');
	});
	it('applies an offset after the anchor at the default time', () => {
		const m = run(parse('- [ ] A ⏳ 2026-10-14 [remind:: scheduled+2h]'), S(), '2026-10-12', '2026-10-20');
		expect(m.map((x) => x.at)).toEqual([at('2026-10-14 11:00')]);
	});
	it('skips a relative reminder whose anchor is missing', () => {
		expect(run(parse('- [ ] A [remind:: start-1d]'), S(), '2026-10-12', '2026-10-20')).toEqual([]);
	});
	it('says "Due today" on the due date', () => {
		const m = run(parse('- [ ] A 📅 2026-10-16 [remind:: due@09:00]'), S(), '2026-10-12', '2026-10-20');
		expect(m[0].body).toBe('Due today');
	});
	it('respects from (inclusive) and to (exclusive)', () => {
		const t = parse('- [ ] A [remind:: 2026-10-14 15:30]');
		expect(run(t, S(), '2026-10-14 15:30', '2026-10-20')).toHaveLength(1);
		expect(run(t, S(), '2026-10-12', '2026-10-14 15:30')).toHaveLength(0);
	});
});

describe('default rules', () => {
	it('applies to a due Task without reminders of its own', () => {
		const m = run(parse('- [ ] A 📅 2026-10-16'), S(), '2026-10-12', '2026-10-20');
		expect(m.map((x) => x.at)).toEqual([at('2026-10-15 09:00'), at('2026-10-16 09:00')]);
	});
	it('does not apply when the Task has its own reminder or no due date', () => {
		const s = S();
		expect(run(parse('- [ ] A 📅 2026-10-16 [remind:: due-3d]'), s, '2026-10-12', '2026-10-20').map((x) => x.at)).toEqual([
			at('2026-10-13 09:00'),
		]);
		expect(run(parse('- [ ] A'), s, '2026-10-12', '2026-10-20')).toEqual([]);
	});
});

describe('lead time', () => {
	const s = S({ defaultRules: [] });
	it('starts ceil(estimate / focus hours) + buffer days before the due date', () => {
		const m = run(parse('- [ ] Write 📅 2026-10-20 [estimate:: 10h]'), s, '2026-10-12', '2026-10-30');
		expect(m).toHaveLength(1);
		expect(m[0].kind).toBe('lead');
		expect(m[0].at).toEqual(at('2026-10-16 09:00'));
		expect(m[0].body).toBe('Start now: about 10h of work, due Tue 20 Oct');
	});
	it('is skipped when another reminder falls on the same moment', () => {
		const m = run(parse('- [ ] Write 📅 2026-10-20 [estimate:: 10h] [remind:: due-4d]'), s, '2026-10-12', '2026-10-30');
		expect(m.map((x) => x.kind)).toEqual(['relative']);
	});
	it('can be turned off', () => {
		expect(run(parse('- [ ] Write 📅 2026-10-20 [estimate:: 10h]'), S({ defaultRules: [] }), '2026-10-12', '2026-10-30', NOW, { leadTime: false })).toEqual([]);
	});
});

describe('escalation', () => {
	const tasks = parse('- [ ] Late 📅 2026-10-10');
	it('repeats after the due moment following the steps, the last step repeating', () => {
		const s = S({ defaultRules: [], escalation: { steps: [1440, 720], maxPerDay: 5, maxDays: 14 } });
		const m = run(tasks, s, '2026-10-10', '2026-10-14');
		expect(m.every((x) => x.kind === 'escalation')).toBe(true);
		expect(m.map((x) => x.at)).toEqual([
			at('2026-10-11 09:00'),
			at('2026-10-11 21:00'),
			at('2026-10-12 09:00'),
			at('2026-10-12 21:00'),
			at('2026-10-13 09:00'),
			at('2026-10-13 21:00'),
		]);
		expect(m[0].body).toBe('Overdue since Sat 10 Oct');
	});
	it('caps moments per calendar day', () => {
		const s = S({ defaultRules: [], escalation: { steps: [720], maxPerDay: 1, maxDays: 14 } });
		const m = run(tasks, s, '2026-10-10', '2026-10-13');
		expect(m.map((x) => x.at)).toEqual([at('2026-10-10 21:00'), at('2026-10-11 09:00'), at('2026-10-12 09:00')]);
	});
	it('is priority 4, then 5 after three days overdue', () => {
		const s = S({ defaultRules: [], escalation: { steps: [1440], maxPerDay: 3, maxDays: 14 } });
		const m = run(tasks, s, '2026-10-10', '2026-10-16', at('2026-10-15 10:00'));
		expect(m.map((x) => x.priority)).toEqual([4, 4, 5, 5, 5]);
	});
	it('stops maxDays after the due moment', () => {
		const s = S({ defaultRules: [], escalation: { steps: [1440], maxPerDay: 3, maxDays: 2 } });
		const m = run(tasks, s, '2026-10-10', '2026-10-20', at('2026-10-19 10:00'));
		expect(m.map((x) => x.at)).toEqual([at('2026-10-11 09:00'), at('2026-10-12 09:00')]);
	});
	it('does nothing for a Task that is not overdue', () => {
		const s = S({ defaultRules: [] });
		expect(run(parse('- [ ] Soon 📅 2026-10-20'), s, '2026-10-12', '2026-10-30')).toEqual([]);
	});
});

describe('priority', () => {
	it('uses 4 for high and the ntfy priority otherwise', () => {
		const s = S({ defaultRules: [] });
		const m = run(parse('- [ ] A ⏫ [remind:: 2026-10-14 10:00]', '- [ ] B [remind:: 2026-10-14 11:00]'), s, '2026-10-12', '2026-10-20');
		expect(m.map((x) => x.priority)).toEqual([4, 3]);
	});
});

describe('quiet hours', () => {
	const quiet = { enabled: true, start: '22:00', end: '07:00' };
	it('moves a moment before midnight to the end of the window next day', () => {
		expect(applyQuietHours(at('2026-10-16 23:00'), 'relative', quiet)).toEqual(at('2026-10-17 07:00'));
	});
	it('moves a moment after midnight to the end of the window the same day', () => {
		expect(applyQuietHours(at('2026-10-16 02:00'), 'lead', quiet)).toEqual(at('2026-10-16 07:00'));
	});
	it('leaves moments outside the window, at the end, and at the start edge correctly', () => {
		expect(applyQuietHours(at('2026-10-16 07:00'), 'relative', quiet)).toEqual(at('2026-10-16 07:00'));
		expect(applyQuietHours(at('2026-10-16 21:59'), 'relative', quiet)).toEqual(at('2026-10-16 21:59'));
		expect(applyQuietHours(at('2026-10-16 22:00'), 'relative', quiet)).toEqual(at('2026-10-17 07:00'));
	});
	it('handles a window that does not wrap and a disabled one', () => {
		const day = { enabled: true, start: '13:00', end: '14:00' };
		expect(applyQuietHours(at('2026-10-16 13:30'), 'digest', day)).toEqual(at('2026-10-16 14:00'));
		expect(applyQuietHours(at('2026-10-16 23:00'), 'relative', { ...quiet, enabled: false })).toEqual(at('2026-10-16 23:00'));
	});
	it('never moves fixed reminders', () => {
		expect(applyQuietHours(at('2026-10-16 23:00'), 'fixed', quiet)).toEqual(at('2026-10-16 23:00'));
	});
	it('applies inside reminderMoments, including a moment shifted into the range', () => {
		const s = S({ quietHours: quiet });
		const t = parse('- [ ] A 📅 2026-10-16 [remind:: due@23:00]', '- [ ] B [remind:: 2026-10-16 23:00]');
		const m = run(t, s, '2026-10-17 06:00', '2026-10-17 08:00');
		expect(m.map((x) => [x.title, x.at])).toEqual([['A', at('2026-10-17 07:00')]]);
		const fixed = run(t, s, '2026-10-16 22:00', '2026-10-17 00:00');
		expect(fixed.map((x) => [x.title, x.kind])).toEqual([['B', 'fixed']]);
	});
});

describe('digest', () => {
	const drun = (t: ReturnType<typeof parse>, s: ReminderSettings, from: string, to: string) => run(t, s, from, to, NOW, { digest: true });
	const tasks = parse('- [ ] Write report 📅 2026-10-14', '- [ ] Call Sam ⏳ 2026-10-13', '- [ ] Far away 📅 2026-12-01', '- [x] Done 📅 2026-10-13');
	const ds = (over: Partial<ReminderSettings['digest']> = {}) =>
		S({ defaultRules: [], digest: { frequency: 'daily', time: '08:00', weekday: 1, weeksAhead: 2, ...over } });
	it('lists open Tasks due or scheduled in the next weeks, soonest first', () => {
		const m = drun(tasks, ds(), '2026-10-12', '2026-10-13');
		expect(m).toHaveLength(1);
		expect(m[0].kind).toBe('digest');
		expect(m[0].key).toBe('digest-202610120800');
		expect(m[0].task).toBeNull();
		expect(m[0].title).toBe('Upcoming: 2 tasks');
		expect(m[0].body).toBe('Tue 13 Oct · Call Sam\nWed 14 Oct · Write report');
		expect(m[0].priority).toBe(3);
	});
	it('runs every day when daily and on the weekday when weekly', () => {
		expect(drun(tasks, ds(), '2026-10-12', '2026-10-15')).toHaveLength(3);
		const w = drun([...tasks, ...parse('- [ ] Later 📅 2026-10-25')], ds({ frequency: 'weekly' }), '2026-10-11', '2026-10-20');
		expect(w.map((x) => x.at)).toEqual([at('2026-10-12 08:00'), at('2026-10-19 08:00')]);
	});
	it('is skipped when nothing is coming and when disabled', () => {
		expect(drun(parse('- [ ] Far away 📅 2026-12-01'), ds(), '2026-10-12', '2026-10-15')).toEqual([]);
		expect(run(tasks, ds(), '2026-10-12', '2026-10-15')).toEqual([]);
	});
	it('widens with weeksAhead and caps the list at ten lines', () => {
		expect(drun(tasks, ds({ weeksAhead: 4 }), '2026-10-12', '2026-10-13')[0].title).toBe('Upcoming: 2 tasks');
		const many = parse(...Array.from({ length: 12 }, (_, i) => `- [ ] T${i} 📅 2026-10-${String(13 + (i % 5)).padStart(2, '0')}`));
		const body = drun(many, ds(), '2026-10-12', '2026-10-13')[0].body.split('\n');
		expect(body).toHaveLength(11);
		expect(body[10]).toBe('… and 2 more');
	});
});

describe('open Tasks only and stable keys', () => {
	it('ignores done and cancelled Tasks', () => {
		const t = parse('- [x] A 📅 2026-10-16 [remind:: due-1d]', '- [-] B [remind:: 2026-10-14 10:00]');
		expect(run(t, S(), '2026-10-12', '2026-10-20')).toEqual([]);
	});
	it('keeps keys when the line moves within its note', () => {
		const a = parse('- [ ] A 📅 2026-10-16 [estimate:: 10h]');
		const b = parse('# Heading', '', 'text', '- [ ] A 📅 2026-10-16 [estimate:: 10h]');
		expect(b[0].lineNumber).not.toBe(a[0].lineNumber);
		expect(taskKey(a[0])).toBe(taskKey(b[0]));
		const ka = run(a, S(), '2026-10-12', '2026-10-30').map((m) => m.key);
		const kb = run(b, S(), '2026-10-12', '2026-10-30').map((m) => m.key);
		expect(ka.length).toBeGreaterThan(1);
		expect(ka).toEqual(kb);
		for (const k of ka) {
			expect(k).toMatch(/^[-_A-Za-z0-9]+$/);
			expect(k.length).toBeLessThanOrEqual(60);
		}
		expect(new Set(ka).size).toBe(ka.length);
	});
	it('gives different keys to different Tasks', () => {
		const t = parse('- [ ] A', '- [ ] B');
		expect(taskKey(t[0])).not.toBe(taskKey(t[1]));
	});
});

describe('catchUp', () => {
	const t = parse('- [ ] A [remind:: 2026-10-12 01:00]', '- [ ] B [remind:: 2026-10-12 05:00]', '- [ ] C [remind:: 2026-10-12 08:00]', '- [ ] D [remind:: 2026-10-12 11:00]');
	const all = run(t, S(), '2026-10-11', '2026-10-13');
	const titles = (ms: { title: string }[]) => ms.map((m) => m.title);
	it('returns moments after the last run, up to now', () => {
		expect(titles(catchUp(all, at('2026-10-12 04:00'), NOW, 12))).toEqual(['B', 'C']);
	});
	it('limits to the window when the last run is older', () => {
		expect(titles(catchUp(all, at('2026-10-10 00:00'), NOW, 3))).toEqual(['C']);
	});
	it('excludes a moment exactly at lastRun, includes one exactly at now, and returns none for a null lastRun', () => {
		expect(titles(catchUp(all, at('2026-10-12 05:00'), at('2026-10-12 08:00'), 12))).toEqual(['C']);
		expect(catchUp(all, null, NOW, 12)).toEqual([]);
	});
});
