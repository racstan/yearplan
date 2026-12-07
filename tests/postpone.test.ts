import { describe, expect, it } from 'vitest';
import moment from 'moment';
import { parseTaskLine } from '../src/tasks/parse';
import { postponeTask } from '../src/tasks/postpone';
import { postponeLine } from '../src/views/line-edit';

const TODAY = '2026-12-09'; // Wednesday
const task = (line: string) => parseTaskLine(line, { path: 'a.md', lineNumber: 0 })!;

describe('postponeTask', () => {
	it('shifts every set date by the same amount from the placing date', () => {
		const r = postponeTask(task('- [ ] x 🛫 2026-12-12 ⏳ 2026-12-14 📅 2026-12-20'), '1w', TODAY, moment as never);
		expect(r).toEqual({ startDate: '2026-12-19', scheduledDate: '2026-12-21', dueDate: '2026-12-27' });
	});
	it('measures a past placing date from today', () => {
		const r = postponeTask(task('- [ ] x ⏳ 2026-12-01 📅 2026-12-05'), '1d', TODAY, moment as never);
		expect(r.scheduledDate).toBe('2026-12-10');
		expect(r.dueDate).toBe('2026-12-14');
	});
	it('uses the Due date when there is no Scheduled date', () => {
		expect(postponeTask(task('- [ ] x 📅 2026-12-09'), { days: 3 }, TODAY, moment as never).dueDate).toBe('2026-12-12');
	});
	it('gives an undated Task a Scheduled date', () => {
		expect(postponeTask(task('- [ ] x'), '1d', TODAY, moment as never)).toEqual({ startDate: null, scheduledDate: '2026-12-10', dueDate: null });
	});
	it('next Monday is the first Monday after the placing date or today', () => {
		expect(postponeTask(task('- [ ] x ⏳ 2026-12-10'), 'nextMonday', TODAY, moment as never).scheduledDate).toBe('2026-12-14');
		expect(postponeTask(task('- [ ] x ⏳ 2026-12-14'), 'nextMonday', TODAY, moment as never).scheduledDate).toBe('2026-12-21');
		expect(postponeTask(task('- [ ] x'), 'nextMonday', '2026-12-14', moment as never).scheduledDate).toBe('2026-12-21');
	});
});

describe('postponeLine', () => {
	it('writes the moved dates and keeps the rest', () => {
		expect(postponeLine(task('- [ ] Pay rent ⏳ 2026-12-09'), '1d', TODAY, moment as never)).toBe('- [ ] Pay rent ⏳ 2026-12-10');
	});
});
