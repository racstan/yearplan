import moment from 'moment';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseTasksInFile } from '../src/tasks/parse';
import { currentPeriod, instanceAt, normalizeCustomPeriods, periodDayGroups, stepPeriod, tasksInPeriod, type CustomPeriodDef } from '../src/views/custom-periods';
import { dotCount, miniMonth, shiftMonth } from '../src/views/mini-calendar';
import { doneCounts, yearHeatmap } from '../src/views/year-heatmap';

const d = (s: string) => moment(s, 'YYYY-MM-DD');
const MONTHS = Array.from({ length: 12 }, (_, i) => moment({ month: i }).format('MMM'));

beforeAll(() => {
	moment.locale('en-gb');
});
afterAll(() => {
	moment.locale('en');
});

describe('mini calendar', () => {
	const tasks = parseTasksInFile(['- [ ] A ⏳ 2026-03-02', '- [ ] B 📅 2026-03-02', '- [ ] C 📅 2026-03-02', '- [x] D ⏳ 2026-03-03', '- [ ] E 📅 2026-03-01'].join('\n'), 'n.md');
	const build = () => miniMonth(d('2026-03-15'), tasks, '2026-03-10', '2026-03-04');

	it('lays out Monday-first weeks with week numbers', () => {
		const weeks = build();
		expect(weeks[0].start).toBe('2026-02-23');
		expect(weeks[0].number).toBe(9);
		expect(weeks[0].days).toHaveLength(7);
		expect(weeks[0].days[0].inMonth).toBe(false);
	});
	it('counts open tasks and marks today, selected and overdue', () => {
		const weeks = build();
		const days = weeks.flatMap((w) => w.days);
		const find = (s: string) => days.find((x) => x.date === s)!;
		expect(find('2026-03-02').count).toBe(3);
		expect(find('2026-03-03').count).toBe(0);
		expect(find('2026-03-10').isToday).toBe(true);
		expect(find('2026-03-04').isSelected).toBe(true);
		expect(find('2026-03-01').overdue).toBe(true);
		expect(find('2026-03-02').overdue).toBe(true);
	});
	it('buckets dots and steps months', () => {
		expect([0, 1, 2, 3, 9].map(dotCount)).toEqual([0, 1, 2, 3, 3]);
		expect(shiftMonth(d('2026-03-15'), 1)).toBe('2026-04-01');
		expect(shiftMonth(d('2026-01-31'), -1)).toBe('2025-12-01');
	});
});

describe('year heatmap', () => {
	const tasks = parseTasksInFile(['- [x] A ✅ 2026-01-05', '- [x] B ✅ 2026-01-05', '- [x] C ✅ 2026-12-31', '- [x] D ✅ 2025-12-31', '- [ ] E ⏳ 2026-01-05'].join('\n'), 'n.md');
	it('counts done tasks of the year by done date', () => {
		const c = doneCounts(tasks, 2026);
		expect(c.get('2026-01-05')).toBe(2);
		expect(c.get('2026-12-31')).toBe(1);
		expect(c.has('2025-12-31')).toBe(false);
	});
	it('lays out week columns with null outside the year', () => {
		const h = yearHeatmap(tasks, 2026, 1, MONTHS);
		expect(h.weeks).toHaveLength(53);
		expect(h.weeks.every((w) => w.length === 7)).toBe(true);
		// 2026-01-01 is a Thursday: the Monday-first column has three leading nulls.
		expect(h.weeks[0].slice(0, 3)).toEqual([null, null, null]);
		expect(h.weeks[0][3]?.date).toBe('2026-01-01');
		expect(h.weeks[1][0]?.date).toBe('2026-01-05');
		expect(h.weeks[1][0]).toMatchObject({ count: 2, level: 2 });
		expect(h.total).toBe(3);
		expect(h.months[0]).toEqual({ month: 0, label: 'Jan', week: 0 });
		expect(h.months[1].week).toBe(4);
	});
	it('follows a Sunday-first week', () => {
		const h = yearHeatmap(tasks, 2026, 0, MONTHS);
		expect(h.weeks[0][4]?.date).toBe('2026-01-01');
	});
});

describe('custom periods', () => {
	const sprint: CustomPeriodDef = { name: 'Sprint', start: '2026-01-05', lengthDays: 14, repeat: true };
	const once: CustomPeriodDef = { name: 'Q', start: '2026-01-05', lengthDays: 14, repeat: false };
	it('finds the current instance', () => {
		expect(currentPeriod(sprint, '2026-01-05')).toEqual({ name: 'Sprint', index: 1, start: '2026-01-05', end: '2026-01-18' });
		expect(currentPeriod(sprint, '2026-01-19')?.index).toBe(2);
		expect(currentPeriod(sprint, '2026-01-04')).toBeNull();
		expect(currentPeriod(once, '2026-01-18')?.index).toBe(1);
		expect(currentPeriod(once, '2026-01-19')).toBeNull();
	});
	it('steps and stops at the edges', () => {
		const first = instanceAt(sprint, 1)!;
		expect(stepPeriod(sprint, first, -1)).toBeNull();
		expect(stepPeriod(sprint, first, 1)?.start).toBe('2026-01-19');
		expect(stepPeriod(once, instanceAt(once, 1)!, 1)).toBeNull();
	});
	it('selects tasks by taskDay and groups by day', () => {
		const tasks = parseTasksInFile(['- [ ] A ⏳ 2026-01-06', '- [x] B 📅 2026-01-06', '- [ ] C 📅 2026-01-18', '- [ ] D ⏳ 2026-01-19', '- [ ] E'].join('\n'), 'n.md');
		const inst = instanceAt(sprint, 1)!;
		expect(tasksInPeriod(tasks, inst)).toHaveLength(3);
		expect(tasksInPeriod(tasks, inst, true)).toHaveLength(2);
		expect(periodDayGroups(tasks, inst).map((g) => [g.date, g.tasks.length])).toEqual([
			['2026-01-06', 2],
			['2026-01-18', 1],
		]);
	});
	it('drops bad definitions', () => {
		const out = normalizeCustomPeriods([
			{ name: ' Sprint ', start: '2026-01-05', lengthDays: 14, repeat: true },
			{ name: '', start: '2026-01-05', lengthDays: 14 },
			{ name: 'Bad date', start: '2026-02-30', lengthDays: 14 },
			{ name: 'Zero', start: '2026-01-05', lengthDays: 0 },
			{ name: 'sprint', start: '2026-01-05', lengthDays: 7 },
			'x',
			null,
		]);
		expect(out).toEqual([{ name: 'Sprint', start: '2026-01-05', lengthDays: 14, repeat: true }]);
		expect(normalizeCustomPeriods(undefined)).toEqual([]);
	});
});
