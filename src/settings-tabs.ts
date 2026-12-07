// Pure: the tabs of the settings page and which feature switches each one shows. Every id in `FEATURES` must be
// listed in exactly one tab (a unit test checks it), so a new feature cannot be forgotten.
import type { FeatureId } from './features';

export type SettingsTabId = 'general' | 'views' | 'tasks' | 'journal' | 'reminders' | 'ai';

export interface SettingsTabDef {
	id: SettingsTabId;
	name: string;
	/** The feature switches this tab shows, next to their options. */
	features: readonly FeatureId[];
}

export const SETTINGS_TABS: readonly SettingsTabDef[] = [
	{ id: 'general', name: 'General', features: ['view', 'view.ribbon', 'view.quickCapture', 'view.quickCapture.naturalDates', 'taskDetails', 'postpone', 'subtasks', 'dependencies', 'timeTracking'] },
	{ id: 'views', name: 'Views', features: ['view.year', 'view.quarter', 'view.month', 'view.week', 'view.day', 'view.periods', 'view.miniCalendar', 'view.yearHeatmap', 'view.customPeriods'] },
	{
		id: 'tasks',
		name: 'Task views',
		features: ['tasks', 'tasks.today', 'tasks.upcoming', 'tasks.inbox', 'tasks.inProgress', 'tasks.flagged', 'tasks.tags', 'tasks.review', 'tasks.completed', 'tasks.table', 'tasks.board', 'tasks.roadmap', 'tasks.habits', 'tasks.events', 'tasks.pinned', 'tasks.savedFilters', 'queryBlocks'],
	},
	{
		id: 'journal',
		name: 'Journal',
		features: [
			'journal',
			'journal.ribbon',
			'journal.day',
			'journal.week',
			'journal.month',
			'journal.quarter',
			'journal.year',
			'journal.carryOver',
			'journal.carryOver.copy',
			'journal.templater',
		],
	},
	{
		id: 'reminders',
		name: 'Reminders',
		features: ['reminders', 'reminders.notice', 'reminders.desktop', 'reminders.ntfy', 'reminders.leadTime', 'reminders.escalation', 'reminders.digest'],
	},
	{ id: 'ai', name: 'AI', features: ['ai', 'ai.claudian', 'ai.ohMyClaudian', 'ai.copilot'] },
];

export const DEFAULT_SETTINGS_TAB: SettingsTabId = 'general';

/** A remembered tab id when it still exists, else the first tab. */
export function normalizeSettingsTab(saved: unknown): SettingsTabId {
	return SETTINGS_TABS.find((t) => t.id === saved)?.id ?? DEFAULT_SETTINGS_TAB;
}
