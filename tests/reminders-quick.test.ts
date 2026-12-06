import { describe, expect, it } from 'vitest';
import { hasReminder, quickReminders, withReminder } from '../src/reminders/quick-reminders';
import { parseReminder } from '../src/tasks/fields';
import { parseTasksInFile } from '../src/tasks/parse';
import { serializeTask } from '../src/tasks/serialize';

const task = (line: string) => parseTasksInFile(line, 'n.md')[0];

describe('quickReminders', () => {
	it('offers soon moments for a Task without dates', () => {
		const offers = quickReminders(task('- [ ] Call Ann'), new Date(2026, 3, 8, 14, 10));
		expect(offers.map((o) => o.label)).toEqual(['In 1 hour', 'This evening, 20:00', 'Tomorrow, 09:00']);
		expect(offers[0].reminder).toEqual({ kind: 'fixed', at: '2026-04-08 15:10' });
		expect(offers[2].reminder).toEqual({ kind: 'fixed', at: '2026-04-09 09:00' });
	});

	it('drops this evening when it is nearly evening, and wraps tomorrow over a month end', () => {
		const offers = quickReminders(task('- [ ] Call Ann'), new Date(2026, 3, 30, 19, 45), '08:30');
		expect(offers.map((o) => o.label)).toEqual(['In 1 hour', 'Tomorrow, 08:30']);
		expect(offers[1].reminder).toEqual({ kind: 'fixed', at: '2026-05-01 08:30' });
	});

	it('offers offsets from the Due and Scheduled dates', () => {
		const offers = quickReminders(task('- [ ] Draft ⏳ 2026-04-09 📅 2026-04-10'), new Date(2026, 3, 8, 9));
		const specs = offers.filter((o) => o.reminder.kind === 'relative').map((o) => o.reminder);
		expect(specs).toEqual([
			parseReminder('due@09:00'),
			parseReminder('due-1d@09:00'),
			parseReminder('due-1w@09:00'),
			parseReminder('scheduled@09:00'),
		]);
	});

	it('leaves out what the Task already has', () => {
		const offers = quickReminders(task('- [ ] Draft 📅 2026-04-10 [remind:: due-1d@09:00]'), new Date(2026, 3, 8, 9));
		expect(offers.some((o) => o.label.startsWith('1 day before'))).toBe(false);
	});
});

describe('withReminder', () => {
	it('adds a [remind:: ] field once', () => {
		const t = task('- [ ] Draft 📅 2026-04-10');
		const r = parseReminder('due-1d@09:00')!;
		const next = withReminder(t, r);
		expect(serializeTask(next)).toBe('- [ ] Draft 📅 2026-04-10 [remind:: due-1d@09:00]');
		expect(hasReminder(next, r)).toBe(true);
		expect(withReminder(next, r)).toBe(next);
	});
});
