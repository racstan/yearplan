import { describe, expect, it } from 'vitest';
import { firedId, formatSteps, obsidianLink, parseSteps, pruneFired, randomTopic } from '../src/reminders/reminder-text';

describe('steps', () => {
	it('parses m, h and d', () => {
		expect(parseSteps('1d, 1d, 12h, 12h, 6h')).toEqual([1440, 1440, 720, 720, 360]);
		expect(parseSteps('90m;2H')).toEqual([90, 120]);
	});
	it('rejects bad input', () => {
		expect(parseSteps('')).toBeNull();
		expect(parseSteps('1d, soon')).toBeNull();
		expect(parseSteps('12')).toBeNull();
		expect(parseSteps('0h')).toBeNull();
	});
	it('formats with the largest whole unit and round-trips', () => {
		expect(formatSteps([1440, 720, 90, 2880])).toBe('1d, 12h, 90m, 2d');
		expect(parseSteps(formatSteps([1440, 720, 90]))).toEqual([1440, 720, 90]);
	});
});

describe('obsidianLink', () => {
	it('encodes vault and path', () => {
		expect(obsidianLink('My Vault', 'Notes/a b#1.md')).toBe('obsidian://open?vault=My%20Vault&file=Notes%2Fa%20b%231.md');
	});
});

describe('randomTopic', () => {
	it('is yearplan- plus 16 base36 characters', () => {
		const t = randomTopic(Uint8Array.from({ length: 16 }, (_, i) => i * 17));
		expect(t).toMatch(/^yearplan-[0-9a-z]{16}$/);
		expect(t.length).toBeLessThanOrEqual(64);
	});
});

describe('pruneFired', () => {
	it('drops entries older than two days', () => {
		const now = new Date(2026, 9, 12, 10);
		const at = (h: number) => new Date(now.getTime() + h * 3_600_000);
		const old = firedId({ key: 'a', at: at(-49) });
		const recent = firedId({ key: 'b', at: at(-47) });
		const future = firedId({ key: 'c', at: at(5) });
		expect(pruneFired([old, recent, future, 'junk'], now)).toEqual([recent, future]);
	});
	it('gives different ids for the same key at different times', () => {
		const d = new Date(2026, 9, 12, 10);
		expect(firedId({ key: 'a', at: d })).not.toBe(firedId({ key: 'a', at: new Date(d.getTime() + 1) }));
	});
});
