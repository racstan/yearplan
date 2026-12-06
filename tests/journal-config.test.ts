import { describe, expect, it } from 'vitest';
import { resolvePeriodConfig } from '../src/journal/config';
import { defaultJournalSettings, normalizeJournalSettings } from '../src/journal/journal-settings';

const own = () => defaultJournalSettings().periods;

describe('resolvePeriodConfig', () => {
	it('falls back to defaults', () => {
		const c = resolvePeriodConfig(own(), undefined, undefined);
		expect(c.day).toEqual({ enabled: true, folder: '', format: 'YYYY-MM-DD', templatePath: '' });
		expect(c.week.format).toBe('gggg-[W]ww');
		expect(c.quarter.format).toBe('YYYY-[Q]Q');
	});

	it('uses core Daily Notes for the day only', () => {
		const core = { folder: 'Core', format: 'DD.MM.YYYY', template: 'T/core' };
		const c = resolvePeriodConfig(own(), undefined, core);
		expect(c.day).toMatchObject({ folder: 'Core', format: 'DD.MM.YYYY', templatePath: 'T/core' });
		expect(c.week.folder).toBe('');
	});

	it('prefers Periodic Notes over core', () => {
		const pn = { daily: { enabled: true, folder: 'PN', format: 'YYYYMMDD', template: '' }, weekly: { enabled: false, folder: 'W', format: 'gggg-ww', template: 'T/w' } };
		const core = { folder: 'Core', format: 'DD.MM.YYYY', template: 'T/core' };
		const c = resolvePeriodConfig(own(), pn, core);
		expect(c.day).toMatchObject({ folder: 'PN', format: 'YYYYMMDD', templatePath: 'T/core' }); // empty PN template falls through
		expect(c.week).toMatchObject({ enabled: false, folder: 'W', format: 'gggg-ww', templatePath: 'T/w' });
	});

	it('prefers own settings per field', () => {
		const o = own();
		o.day = { enabled: false, folder: 'Mine', format: '', template: '' };
		const pn = { daily: { enabled: true, folder: 'PN', format: 'YYYYMMDD', template: '' } };
		const c = resolvePeriodConfig(o, pn, undefined);
		expect(c.day).toMatchObject({ enabled: false, folder: 'Mine', format: 'YYYYMMDD' });
	});

	it('reads the older flat Periodic Notes shape', () => {
		const pn = { weeklyNoteFolder: 'Weeks', weeklyNoteFormat: 'gggg-[W]ww', weeklyNoteTemplate: 'tpl' };
		expect(resolvePeriodConfig(own(), pn, undefined).week).toMatchObject({ folder: 'Weeks', templatePath: 'tpl' });
	});

	it('keeps the Yearly note always enabled', () => {
		const o = own();
		o.year.enabled = false;
		expect(resolvePeriodConfig(o, { yearly: { enabled: false } }, undefined).year.enabled).toBe(true);
	});
});

describe('normalizeJournalSettings', () => {
	it('fills gaps and rejects bad values', () => {
		const s = normalizeJournalSettings({ carryOver: 'bogus' as never, lookbackDays: -3, periods: { day: { folder: 'D' } } as never });
		expect(s.carryOver).toBe('show');
		expect(s.lookbackDays).toBe(30);
		expect(s.periods.day).toEqual({ enabled: null, folder: 'D', format: '', template: '' });
		expect(s.periods.year.folder).toBe('');
	});
});
