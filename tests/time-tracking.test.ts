import { describe, expect, it } from 'vitest';
import { parseTaskLine } from '../src/tasks/parse';
import { serializeTask } from '../src/tasks/serialize';
import { clockIn, clockOut, formatClock, formatRunning, runningMinutes } from '../src/tasks/time-tracking';
import { clockLine } from '../src/views/line-edit';

const task = (line: string) => parseTaskLine(line, { path: 'a.md', lineNumber: 0 })!;
const at = (h: number, min: number) => new Date(2026, 11, 9, h, min);

describe('time tracking fields', () => {
	it('parses and writes [clock::] and [spent::]', () => {
		const line = '- [ ] Write ⏳ 2026-12-09 [estimate:: 2h] [spent:: 1h30m] [clock:: 2026-12-09T09:15]';
		const t = task(line);
		expect(t.spentMinutes).toBe(90);
		expect(t.clockStart).toBe('2026-12-09T09:15');
		expect(t.description).toBe('Write');
		expect(serializeTask(t)).toBe(line);
	});
	it('ignores a malformed clock', () => {
		expect(task('- [ ] x [clock:: 2026-13-40T99:99]').clockStart).toBeNull();
	});
});

describe('clock in and out', () => {
	it('clocks in and measures the running time', () => {
		const t = clockIn(task('- [ ] x'), at(9, 0));
		expect(t.clockStart).toBe('2026-12-09T09:00');
		expect(runningMinutes(t, at(9, 42))).toBe(42);
		expect(formatRunning(42)).toBe('0:42');
		expect(formatRunning(65)).toBe('1:05');
		expect(clockIn(t, at(10, 0)).clockStart).toBe('2026-12-09T09:00');
	});
	it('clocks out: adds to spent and removes the clock', () => {
		const t = clockOut(task('- [ ] x [spent:: 30m] [clock:: 2026-12-09T09:00]'), at(10, 15));
		expect(t.clockStart).toBeNull();
		expect(t.spentMinutes).toBe(105);
		expect(serializeTask(t)).toBe('- [ ] x [spent:: 1h45m]');
	});
	it('does nothing to a Task that is not clocked in', () => {
		const t = task('- [ ] x');
		expect(clockOut(t, at(10, 0))).toBe(t);
	});
	it('formats the clock locally', () => {
		expect(formatClock(at(9, 5))).toBe('2026-12-09T09:05');
	});
	it('clockLine writes the line', () => {
		expect(clockLine(task('- [ ] x'), true, at(9, 0))).toBe('- [ ] x [clock:: 2026-12-09T09:00]');
	});
});
