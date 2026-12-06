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
