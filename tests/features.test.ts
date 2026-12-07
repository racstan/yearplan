import { describe, expect, it } from 'vitest';
import { FEATURE_AREAS, FEATURES, FEATURE_IDS, defaultFeatures, featureGroups, featureTree, isFeatureOn, normalizeFeatures } from '../src/features';
import { effectiveCarryOver, normalizeJournalSettings } from '../src/journal/journal-settings';
import { effectiveMode, enabledModes, VIEW_MODES } from '../src/views/calendar';

describe('registry', () => {
	it('has a known parent for every child, listed after it', () => {
		for (const [i, id] of FEATURE_IDS.entries()) {
			const parent = FEATURES[id].parent;
			if (parent !== null) expect(FEATURE_IDS.indexOf(parent as never)).toBeLessThan(i);
		}
	});
	it('is all on by default', () => {
		expect(Object.values(defaultFeatures()).every(Boolean)).toBe(true);
	});
});

describe('isFeatureOn with three levels', () => {
	it('is off while any ancestor is off', () => {
		const f = defaultFeatures();
		expect(isFeatureOn(f, 'journal.carryOver.copy')).toBe(true);
		f['journal.carryOver'] = false;
		expect(isFeatureOn(f, 'journal.carryOver.copy')).toBe(false);
		f['journal.carryOver'] = true;
		f.journal = false;
		expect(isFeatureOn(f, 'journal.carryOver.copy')).toBe(false);
		expect(isFeatureOn(f, 'journal.carryOver')).toBe(false);
		expect(isFeatureOn(f, 'reminders')).toBe(true);
	});
});

describe('featureTree and featureGroups', () => {
	it('gives depth and parentOn in tree order', () => {
		const f = defaultFeatures();
		f['journal.carryOver'] = false;
		const rows = featureTree(f);
		expect(rows.map((r) => r.id)).toEqual(FEATURE_IDS);
		const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
		expect(byId.view.depth).toBe(0);
		expect(byId['view.day'].depth).toBe(1);
		expect(byId['journal.carryOver.copy'].depth).toBe(2);
		expect(byId['journal.carryOver.copy'].parentOn).toBe(false);
		expect(byId['journal.carryOver'].parentOn).toBe(true);
	});
	it('groups by area in order, keeping every feature once', () => {
		const groups = featureGroups(defaultFeatures());
		expect(groups.map((g) => g.area)).toEqual([...FEATURE_AREAS]);
		expect(groups.flatMap((g) => g.rows.map((r) => r.id)).sort()).toEqual([...FEATURE_IDS].sort());
		expect(groups.find((g) => g.area === 'Tasks')?.rows.map((r) => r.id)).toEqual([
			'tasks',
			'tasks.today',
			'tasks.upcoming',
			'tasks.inbox',
			'tasks.inProgress',
			'tasks.flagged',
			'tasks.tags',
			'tasks.review',
			'tasks.completed', 'tasks.table', 'tasks.board', 'tasks.roadmap', 'tasks.habits', 'tasks.events', 'tasks.pinned', 'tasks.savedFilters',
			'taskDetails', 'postpone', 'subtasks', 'dependencies', 'timeTracking', 'queryBlocks',
		]);
	});
});

describe('effectiveMode', () => {
	it('keeps an enabled mode', () => {
		expect(effectiveMode('week', VIEW_MODES)).toBe('week');
	});
	it('takes the next enabled mode, wrapping', () => {
		expect(effectiveMode('month', ['year', 'day'])).toBe('day');
		expect(effectiveMode('day', ['year', 'month'])).toBe('year');
		expect(effectiveMode('year', ['quarter'])).toBe('quarter');
	});
	it('is null when none is enabled', () => {
		expect(effectiveMode('month', [])).toBeNull();
	});
	it('enabledModes follows the view.<mode> switches and the parent', () => {
		const f = defaultFeatures();
		f['view.week'] = false;
		expect(enabledModes(f)).toEqual(['year', 'quarter', 'month', 'day']);
		f.view = false;
		expect(enabledModes(f)).toEqual([]);
	});
});

describe('carry-over', () => {
	it('saved mode off becomes the switch off', () => {
		expect(normalizeFeatures(null, null, { carryOver: 'off' })['journal.carryOver']).toBe(false);
		expect(normalizeFeatures({ 'journal.carryOver': true }, null, { carryOver: 'off' })['journal.carryOver']).toBe(true);
		expect(normalizeFeatures(null, null, { carryOver: 'copy' })['journal.carryOver']).toBe(true);
	});
	it('mode off reads as show', () => {
		expect(normalizeJournalSettings({ carryOver: 'off' as never }).carryOver).toBe('show');
		expect(normalizeJournalSettings({ carryOver: 'copy' }).carryOver).toBe('copy');
	});
	it('picks the applicable mode', () => {
		expect(effectiveCarryOver('copy', true, true)).toBe('copy');
		expect(effectiveCarryOver('copy', true, false)).toBe('show');
		expect(effectiveCarryOver('show', true, true)).toBe('show');
		expect(effectiveCarryOver('copy', false, true)).toBe('off');
	});
});

describe('normalizeFeatures with new ids', () => {
	it('ignores unknown and non-boolean values, keeps saved ones', () => {
		const f = normalizeFeatures({ 'view.day': false, taskDetails: 'no', bogus: false });
		expect(f['view.day']).toBe(false);
		expect(f.taskDetails).toBe(true);
		expect(f['journal.templater']).toBe(true);
		expect('bogus' in f).toBe(false);
	});
});
