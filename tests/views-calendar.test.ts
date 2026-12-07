import moment from 'moment';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseTasksInFile } from '../src/tasks/parse';
import type { Task } from '../src/tasks/task';
import { densityLevel, monthGrid, movedDates, periodRange, periodTitle, quarterModel, stepPeriod, tasksByDay, weekDays, weekdayNames, yearModel } from '../src/views/calendar';

const d = (s: string) => moment(s, 'YYYY-MM-DD');
const tasks = parseTasksInFile(
	['- [ ] A ⏳ 2026-03-02', '- [ ] B 📅 2026-03-02', '- [x] C ⏳ 2026-03-10 📅 2026-04-01', '- [ ] D', '- [ ] E 📅 2026-05-20'].join('\n'),
	'n.md',
);

beforeAll(() => {
	moment.locale('en-gb'); // Monday-first
});
afterAll(() => {
	moment.locale('en');
});

describe('periods', () => {
	it('gives ranges per mode', () => {
		expect(periodRange(d('2026-03-04'), 'year')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
		expect(periodRange(d('2026-03-04'), 'quarter')).toEqual({ from: '2026-01-01', to: '2026-03-31' });
		expect(periodRange(d('2026-03-04'), 'week')).toEqual({ from: '2026-03-02', to: '2026-03-08' });
		expect(periodRange(d('2026-03-04'), 'day')).toEqual({ from: '2026-03-04', to: '2026-03-04' });
	});
	it('steps and titles', () => {
		expect(stepPeriod(d('2026-01-31'), 'month', 1).format('YYYY-MM-DD')).toBe('2026-02-28');
		expect(periodTitle(d('2026-04-15'), 'quarter')).toBe('Q2 2026');
		expect(periodTitle(d('2026-03-04'), 'month')).toBe('March 2026');
		expect(periodTitle(d('2026-03-04'), 'week')).toBe('2–8 Mar 2026');
		expect(periodTitle(d('2026-03-31'), 'week')).toBe('30 Mar – 5 Apr 2026');
		expect(periodTitle(d('2026-03-04'), 'day')).toBe('Wed 4 Mar 2026');
	});
});

describe('grids', () => {
	it('builds whole weeks for a month, locale first day', () => {
		const weeks = monthGrid(d('2026-03-15'));
		expect(weeks[0][0]).toEqual({ date: '2026-02-23', day: 23, inMonth: false, weekend: false });
		expect(weeks.at(-1)?.at(-1)?.date).toBe('2026-04-05');
		expect(weeks.flat().filter((x) => x.inMonth)).toHaveLength(31);
		expect(weekdayNames(moment)[0]).toBe('Mon');
	});
	it('lists the days of a week', () => {
		expect(weekDays(d('2026-03-04'))).toEqual(['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06', '2026-03-07', '2026-03-08']);
	});
	it('follows a Sunday-first locale', () => {
		moment.locale('en');
		expect(monthGrid(d('2026-03-15'))[0][0].date).toBe('2026-03-01');
		moment.locale('en-gb');
	});
});

describe('tasks per day', () => {
	it('places a Task on its Scheduled date, else its Due date', () => {
		const map = tasksByDay(tasks, { from: '2026-03-01', to: '2026-03-31' });
		expect(map.get('2026-03-02')?.map((t) => t.description)).toEqual(['A', 'B']);
		expect(map.get('2026-03-10')?.map((t) => t.description)).toEqual(['C']);
		expect(map.has('2026-04-01')).toBe(false);
	});
	it('buckets density', () => {
		expect([0, 1, 2, 3, 4, 6, 7, 20].map(densityLevel)).toEqual([0, 1, 2, 2, 3, 3, 4, 4]);
	});
	it('builds the year model with counts', () => {
		const year = yearModel(moment, 2026, tasks);
		expect(year).toHaveLength(12);
		expect(year[2].name).toBe('March');
		expect(year[2].counts.get('2026-03-02')).toBe(2);
	});
	it('groups a quarter by month and week', () => {
		const q = quarterModel(d('2026-02-10'), tasks);
		expect(q.map((m) => m.name)).toEqual(['January', 'February', 'March']);
		expect(q[2].weeks.map((w) => [w.start, w.tasks.map((t) => t.description)])).toEqual([
			['2026-03-02', ['A', 'B']],
			['2026-03-09', ['C']],
		]);
	});
});

describe('movedDates', () => {
	const none = { scheduledDate: null, dueDate: null } as unknown as Task;
	it('moves the due date of a task that has only a due date', () => {
		expect(movedDates({ ...none, dueDate: '2026-12-15' }, '2026-12-17')).toEqual({ scheduledDate: null, dueDate: '2026-12-17' });
	});
	it('moves the scheduled date and leaves the due date alone', () => {
		expect(movedDates({ ...none, scheduledDate: '2026-12-10', dueDate: '2026-12-15' }, '2026-12-20')).toEqual({ scheduledDate: '2026-12-20', dueDate: '2026-12-15' });
	});
	it('schedules a task with no scheduled or due date', () => {
		expect(movedDates(none, '2026-12-17')).toEqual({ scheduledDate: '2026-12-17', dueDate: null });
	});
});
