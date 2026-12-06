import { describe, expect, it, vi } from 'vitest';

vi.mock('obsidian', () => ({ PluginSettingTab: class {}, Setting: class {} }));

const { focusYear, DEFAULT_SETTINGS } = await import('../src/settings');

describe('focusYear', () => {
	it('follows the current year by default', () => {
		expect(focusYear(DEFAULT_SETTINGS, new Date(2026, 11, 6))).toBe(2026);
	});
	it('uses a chosen year', () => {
		expect(focusYear({ ...DEFAULT_SETTINGS, focusYear: 2027 }, new Date(2026, 11, 6))).toBe(2027);
	});
});

describe('mergeSettings', () => {
	it('fills nested journal settings from defaults', async () => {
		const { mergeSettings } = await import('../src/settings');
		const s = mergeSettings({ focusYear: 2027, journal: { carryOver: 'copy' } as never });
		expect(s.focusYear).toBe(2027);
		expect(s.journal.carryOver).toBe('copy');
		expect(s.journal.lookbackDays).toBe(30);
		expect(s.journal.periods.week.format).toBe('');
	});
});
