import moment from 'moment';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dateFromPath, foldersOf, linkTarget, notePath } from '../src/journal/note-path';
import { DEFAULT_FORMATS, nextPeriod, parentDate, parentPeriods, previousPeriod, startOfPeriod, type Period } from '../src/journal/period';

const m = moment;
const d = (s: string) => m(s, 'YYYY-MM-DD');
const iso = (x: moment.Moment) => x.format('YYYY-MM-DD');

beforeAll(() => {
	m.locale('en-gb'); // Monday-first, ISO weeks
});
afterAll(() => {
	m.locale('en');
});

describe('period maths', () => {
	it.each<[Period, string, string, string, string]>([
		['day', '2026-12-06', '2026-12-06', '2026-12-05', '2026-12-07'],
		['week', '2026-12-06', '2026-11-30', '2026-11-23', '2026-12-07'],
		['month', '2026-12-06', '2026-12-01', '2026-11-01', '2027-01-01'],
		['quarter', '2026-12-06', '2026-10-01', '2026-07-01', '2027-01-01'],
		['year', '2026-12-06', '2026-01-01', '2025-01-01', '2027-01-01'],
	])('%s of %s', (period, date, start, prev, next) => {
		expect(iso(startOfPeriod(d(date), period))).toBe(start);
		expect(iso(previousPeriod(d(date), period))).toBe(prev);
		expect(iso(nextPeriod(d(date), period))).toBe(next);
	});

	it('handles ISO-week year edges', () => {
		expect(d('2026-12-31').format('gggg-[W]ww')).toBe('2026-W53');
		expect(d('2027-01-01').format('gggg-[W]ww')).toBe('2026-W53');
		expect(iso(startOfPeriod(d('2027-01-01'), 'week'))).toBe('2026-12-28');
		expect(iso(nextPeriod(d('2026-12-31'), 'week'))).toBe('2027-01-04');
		expect(nextPeriod(d('2026-12-31'), 'week').format('gggg-[W]ww')).toBe('2027-W01');
		expect(previousPeriod(d('2027-01-04'), 'week').format('gggg-[W]ww')).toBe('2026-W53');
	});

	it('lists parent periods and picks the week start for a week', () => {
		expect(parentPeriods('day')).toEqual(['week', 'month']);
		expect(parentPeriods('week')).toEqual(['month']);
		expect(parentPeriods('month')).toEqual(['quarter']);
		expect(parentPeriods('quarter')).toEqual(['year']);
		expect(parentPeriods('year')).toEqual([]);
		// the week of 2026-12-28 starts in December, so its month is December even though most days are in January
		expect(iso(parentDate(d('2027-01-01'), 'week'))).toBe('2026-12-28');
		expect(parentDate(d('2027-01-01'), 'week').format('YYYY-MM')).toBe('2026-12');
	});
});

describe('note paths', () => {
	it('builds a path with and without a folder', () => {
		expect(notePath(d('2026-12-06'), { folder: 'Daily', format: DEFAULT_FORMATS.day })).toBe('Daily/2026-12-06.md');
		expect(notePath(d('2026-12-06'), { folder: '/Daily/', format: DEFAULT_FORMATS.day })).toBe('Daily/2026-12-06.md');
		expect(notePath(d('2026-12-06'), { folder: '', format: DEFAULT_FORMATS.day })).toBe('2026-12-06.md');
	});

	it('round-trips every default format', () => {
		for (const [period, format] of Object.entries(DEFAULT_FORMATS) as [Period, string][]) {
			const date = startOfPeriod(d('2027-01-01'), period);
			const path = notePath(date, { folder: 'J', format });
			const back = dateFromPath(m, path, { folder: 'J', format });
			expect(back && iso(back)).toBe(iso(date));
		}
	});

	it('round-trips subfolder formats and lists folders to create', () => {
		const cfg = { folder: 'Journal', format: 'YYYY/MM/YYYY-MM-DD' };
		const path = notePath(d('2026-12-06'), cfg);
		expect(path).toBe('Journal/2026/12/2026-12-06.md');
		expect(foldersOf(path)).toEqual(['Journal', 'Journal/2026', 'Journal/2026/12']);
		expect(iso(dateFromPath(m, path, cfg)!)).toBe('2026-12-06');
		expect(linkTarget(d('2026-12-06'), cfg)).toBe('2026/12/2026-12-06');
	});

	it('rejects paths that do not match', () => {
		const cfg = { folder: 'Daily', format: 'YYYY-MM-DD' };
		expect(dateFromPath(m, 'Other/2026-12-06.md', cfg)).toBeNull();
		expect(dateFromPath(m, 'Daily/2026-12-06 notes.md', cfg)).toBeNull();
		expect(dateFromPath(m, 'Daily/2026-12.md', cfg)).toBeNull();
		expect(dateFromPath(m, 'Daily/2026-12-06.txt', cfg)).toBeNull();
		expect(dateFromPath(m, 'Daily/2026-13-45.md', cfg)).toBeNull();
	});
});
