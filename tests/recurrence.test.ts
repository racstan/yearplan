import { describe, expect, it } from 'vitest';
import { parseTaskLine } from '../src/tasks/parse';
import { completeTask, nextOccurrence, nextReferenceDate } from '../src/tasks/recurrence';

const parse = (l: string) => parseTaskLine(l, { path: 'a.md', lineNumber: 0 })!;

describe('nextReferenceDate', () => {
	it.each([
		['every day', '2026-03-10', '2026-03-11'],
		['every 3 days', '2026-03-10', '2026-03-13'],
		['every week', '2026-03-10', '2026-03-17'],
		['every 2 weeks', '2026-03-10', '2026-03-24'],
		['every month', '2026-03-10', '2026-04-10'],
		['every month', '2026-01-31', '2026-02-28'],
		['every month', '2024-01-31', '2024-02-29'],
		['every 2 months', '2026-01-31', '2026-03-31'],
		['every month on the 31st', '2026-01-31', '2026-03-31'],
		['every year', '2024-02-29', '2025-02-28'],
		['every year', '2026-06-15', '2027-06-15'],
		['every week on Monday', '2026-03-10', '2026-03-16'], // Tuesday → next Monday
		['every weekday', '2026-03-13', '2026-03-16'], // Friday → Monday
	])('%s from %s → %s', (rule, base, expected) => {
		expect(nextReferenceDate(rule, base)).toBe(expected);
	});

	it('returns null for rules it does not understand', () => {
		expect(nextReferenceDate('whenever you feel like it', '2026-03-10')).toBeNull();
	});
});

describe('nextOccurrence', () => {
	it('keeps relative reminders and drops fixed ones', () => {
		const next = nextOccurrence(parse('- [ ] Rent 🔁 every month 📅 2026-04-10 [remind:: due-1d] [remind:: 2026-04-08 09:00]'), '2026-04-10')!;
		expect(next.reminders).toEqual([{ kind: 'relative', anchor: 'due', offsetMinutes: -1440 }]);
	});
	it('shifts all dates by the same distance', () => {
		const t = parse('- [ ] a 🛫 2026-03-08 ⏳ 2026-03-09 📅 2026-03-10 🔁 every week');
		const n = nextOccurrence(t, '2026-03-12')!;
		expect([n.startDate, n.scheduledDate, n.dueDate]).toEqual(['2026-03-15', '2026-03-16', '2026-03-17']);
		expect(n.status.type).toBe('TODO');
	});

	it('counts from the completion date for "when done"', () => {
		const t = parse('- [ ] a 📅 2026-03-10 🔁 every 2 days when done');
		expect(nextOccurrence(t, '2026-03-20')!.dueDate).toBe('2026-03-22');
	});

	it('uses scheduled, then start, when there is no due date', () => {
		expect(nextOccurrence(parse('- [ ] a ⏳ 2026-03-10 🔁 every day'), '2026-03-10')!.scheduledDate).toBe('2026-03-11');
		expect(nextOccurrence(parse('- [ ] a 🛫 2026-03-10 🔁 every day'), '2026-03-10')!.startDate).toBe('2026-03-11');
	});

	it('gives a dateless next occurrence when the task has no dates', () => {
		const n = nextOccurrence(parse('- [ ] a 🔁 every day'), '2026-03-10')!;
		expect([n.startDate, n.scheduledDate, n.dueDate]).toEqual([null, null, null]);
	});

	it('clears id, dependencies, block link and done date; returns null without recurrence', () => {
		const n = nextOccurrence(parse('- [ ] a 📅 2026-03-10 🔁 every day 🆔 x ⛔ y ^b'), '2026-03-10')!;
		expect([n.id, n.dependsOn, n.blockLink]).toEqual(['', [], null]);
		expect(nextOccurrence(parse('- [ ] a'), '2026-03-10')).toBeNull();
	});
});

describe('completeTask', () => {
	it('writes the next occurrence above the done line', () => {
		const t = parse('  - [ ] Water plants 📅 2026-03-10 🔁 every week [goal:: Home]');
		expect(completeTask(t, '2026-03-11')).toEqual([
			'  - [ ] Water plants 🔁 every week 📅 2026-03-17 [goal:: Home]',
			'  - [x] Water plants 🔁 every week 📅 2026-03-10 ✅ 2026-03-11 [goal:: Home]',
		]);
	});

	it('writes just the done line for a plain task, in the asked format', () => {
		const t = parse('- [ ] a ⏫');
		expect(completeTask(t, '2026-03-11')).toEqual(['- [x] a ⏫ ✅ 2026-03-11']);
		expect(completeTask(t, '2026-03-11', 'dataview')).toEqual(['- [x] a [priority:: high] [completion:: 2026-03-11]']);
	});

	it('leaves an already done task alone', () => {
		expect(completeTask(parse('- [x] a ✅ 2026-01-01 🔁 every day 📅 2026-01-01'), '2026-03-11')).toHaveLength(1);
	});
});
