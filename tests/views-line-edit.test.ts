import { describe, expect, it } from 'vitest';
import { parseTasksInFile } from '../src/tasks/parse';
import { appendLine, captureLine, replaceTaskLine, timeBlockLine } from '../src/views/line-edit';

describe('replaceTaskLine', () => {
	it('swaps the line and keeps CRLF', () => {
		const data = '# Day\r\n- [ ] Call Ann\r\nend';
		const [task] = parseTasksInFile(data.replace(/\r/g, ''), 'd.md');
		expect(replaceTaskLine(data, task, ['- [x] Call Ann'])).toBe('# Day\r\n- [x] Call Ann\r\nend');
	});
	it('refuses when the line has changed', () => {
		const [task] = parseTasksInFile('- [ ] Call Ann', 'd.md');
		expect(replaceTaskLine('- [ ] Call Bob', task, ['x'])).toBeNull();
	});
});

describe('appendLine', () => {
	it('adds a line at the end', () => {
		expect(appendLine('', 'a')).toBe('a\n');
		expect(appendLine('x', 'a')).toBe('x\na\n');
		expect(appendLine('x\r\n', 'a')).toBe('x\r\na\r\n');
	});
});

describe('timeBlockLine', () => {
	it('writes the range and the Scheduled date', () => {
		const [task] = parseTasksInFile('- [ ] 09:00 - 10:00 Write 📅 2026-03-10', 'd.md');
		expect(timeBlockLine(task, '2026-03-05', { start: 600, end: 690 })).toBe('- [ ] 10:00 - 11:30 Write ⏳ 2026-03-05 📅 2026-03-10');
	});
});

describe('captureLine', () => {
	it('builds a Task line with the chosen fields', () => {
		expect(captureLine({ text: 'Buy milk', scheduled: '2026-03-05', due: '2026-03-06', goal: 'Health', estimate: '1h30m' })).toBe(
			'- [ ] Buy milk ⏳ 2026-03-05 📅 2026-03-06 [estimate:: 1h30m] [goal:: Health]',
		);
	});
	it('keeps fields typed into the text and skips empty input', () => {
		expect(captureLine({ text: 'Pay rent ⏫', scheduled: '2026-03-05' })).toBe('- [ ] Pay rent ⏫ ⏳ 2026-03-05');
		expect(captureLine({ text: '  ' })).toBeNull();
	});
});
