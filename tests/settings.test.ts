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

describe('reminder settings', () => {
	it('defaults and fills nested fields from saved data', async () => {
		const { mergeSettings } = await import('../src/settings');
		expect(mergeSettings(null).reminders.defaultTime).toBe('09:00');
		const s = mergeSettings({ reminders: { digest: { weeksAhead: 7 }, defaultTime: '08:15' } as never });
		expect(s.reminders.digest.weeksAhead).toBe(2);
		expect(s.reminders.defaultTime).toBe('08:15');
		expect(s.reminders.escalation.steps).toEqual([1440, 1440, 720, 720, 360]);
	});
});

describe('features', () => {
	it('are all on by default', async () => {
		const { mergeSettings, isEnabled } = await import('../src/settings');
		const s = mergeSettings(null);
		expect(isEnabled(s, 'reminders')).toBe(true);
		expect(isEnabled(s, 'reminders.ntfy')).toBe(true);
	});
	it('take the old reminder switches when no feature switch is saved yet', async () => {
		const { mergeSettings, isEnabled } = await import('../src/settings');
		const s = mergeSettings({ reminders: { channels: { ntfy: false }, digest: { enabled: false } } as never });
		expect(s.features['reminders.ntfy']).toBe(false);
		expect(s.features['reminders.digest']).toBe(false);
		expect(isEnabled(s, 'reminders.notice')).toBe(true);
		expect(mergeSettings({ features: { 'reminders.ntfy': true }, reminders: { channels: { ntfy: false } } } as never).features['reminders.ntfy']).toBe(true);
	});
	it('a child is off while its parent is off', async () => {
		const { mergeSettings, isEnabled } = await import('../src/settings');
		const s = mergeSettings({ features: { reminders: false } } as never);
		expect(s.features['reminders.ntfy']).toBe(true);
		expect(isEnabled(s, 'reminders.ntfy')).toBe(false);
	});
});

describe('task view settings and state', () => {
	it('defaults, fills and drops unknown task views', async () => {
		const { mergeSettings } = await import('../src/settings');
		expect(mergeSettings(null).taskViews).toEqual({ upcomingDays: 14, stallDays: 14, eventsDays: 14 });
		expect(mergeSettings({ taskViews: { upcomingDays: 7 } as never }).taskViews).toEqual({ upcomingDays: 7, stallDays: 14, eventsDays: 14 });
		expect(mergeSettings({ view: { taskView: 'flagged' } as never }).view.taskView).toBe('flagged');
		expect(mergeSettings({ view: { taskView: 'gone' } as never }).view.taskView).toBeNull();
	});
});

describe('view state', () => {
	it('defaults and keeps only valid saved values', async () => {
		const { mergeSettings } = await import('../src/settings');
		expect(mergeSettings(null).view).toEqual({ mode: 'month', taskView: null, customPeriod: null, savedFilter: null, miniMonth: '', date: '', railCollapsed: false, folded: {}, tableSort: null, tableDir: 'asc', tableShowDone: false, boardBy: 'status', roadmapScale: 'Week', roadmapBy: 'note' });
		const s = mergeSettings({ view: { mode: 'year', date: '2026-03-04', railCollapsed: true, folded: { goals: true, bad: 'x' } } as never });
		expect(s.view).toEqual({ mode: 'year', taskView: null, customPeriod: null, savedFilter: null, miniMonth: '', date: '2026-03-04', railCollapsed: true, folded: { goals: true }, tableSort: null, tableDir: 'asc', tableShowDone: false, boardBy: 'status', roadmapScale: 'Week', roadmapBy: 'note' });
		expect(mergeSettings({ view: { mode: 'decade', date: 'soon' } as never }).view.mode).toBe('month');
	});
});
