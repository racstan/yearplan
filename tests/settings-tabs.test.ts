import { describe, expect, it } from 'vitest';
import { FEATURE_IDS } from '../src/features';
import { SETTINGS_TABS, normalizeSettingsTab } from '../src/settings-tabs';

describe('settings tabs', () => {
	it('shows every feature switch in exactly one tab', () => {
		const listed = SETTINGS_TABS.flatMap((t) => t.features);
		expect(new Set(listed).size).toBe(listed.length);
		expect([...listed].sort()).toEqual([...FEATURE_IDS].sort());
	});
	it('has unique tab ids', () => {
		const ids = SETTINGS_TABS.map((t) => t.id);
		expect(new Set(ids).size).toBe(ids.length);
	});
	it('falls back to the first tab for an unknown remembered tab', () => {
		expect(normalizeSettingsTab('journal')).toBe('journal');
		expect(normalizeSettingsTab('gone')).toBe('general');
		expect(normalizeSettingsTab(null)).toBe('general');
	});
});
