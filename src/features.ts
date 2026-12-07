// Pure: Yearplan is modular. Every feature has a switch in `settings.features` (on by default); off hides all its UI
// and stops its background work. A child feature is on only while its parent is on. Add new ids here.

export type FeatureArea = 'View' | 'Tasks' | 'Journal' | 'Reminders' | 'AI';

/** Areas in the order the Features page shows them. */
export const FEATURE_AREAS: readonly FeatureArea[] = ['View', 'Tasks', 'Journal', 'Reminders', 'AI'];

interface FeatureDef {
	parent: string | null;
	name: string;
	area: FeatureArea;
}

// Listed in tree order (a parent before its children): the Features page follows this order.
export const FEATURES = {
	view: { parent: null, name: 'Yearplan view', area: 'View' },
	'view.ribbon': { parent: 'view', name: 'Ribbon icon', area: 'View' },
	'view.year': { parent: 'view', name: 'Year', area: 'View' },
	'view.quarter': { parent: 'view', name: 'Quarter', area: 'View' },
	'view.month': { parent: 'view', name: 'Month', area: 'View' },
	'view.week': { parent: 'view', name: 'Week', area: 'View' },
	'view.day': { parent: 'view', name: 'Day', area: 'View' },
	'view.periods': { parent: 'view', name: 'Periods in the sidebar', area: 'View' },
	'view.miniCalendar': { parent: 'view', name: 'Mini calendar', area: 'View' },
	'view.yearHeatmap': { parent: 'view', name: 'Year heatmap', area: 'View' },
	'view.customPeriods': { parent: 'view', name: 'Custom periods', area: 'View' },
	'view.quickCapture': { parent: 'view', name: 'Quick capture', area: 'View' },
	'view.quickCapture.naturalDates': { parent: 'view.quickCapture', name: 'Natural-language dates', area: 'View' },
	tasks: { parent: 'view', name: 'Task views', area: 'Tasks' },
	'tasks.today': { parent: 'tasks', name: 'Today', area: 'Tasks' },
	'tasks.upcoming': { parent: 'tasks', name: 'Upcoming', area: 'Tasks' },
	'tasks.inbox': { parent: 'tasks', name: 'Inbox', area: 'Tasks' },
	'tasks.inProgress': { parent: 'tasks', name: 'In progress', area: 'Tasks' },
	'tasks.flagged': { parent: 'tasks', name: 'Flagged', area: 'Tasks' },
	'tasks.tags': { parent: 'tasks', name: 'Tags', area: 'Tasks' },
	'tasks.review': { parent: 'tasks', name: 'Review', area: 'Tasks' },
	'tasks.completed': { parent: 'tasks', name: 'Completed', area: 'Tasks' },
	'tasks.table': { parent: 'tasks', name: 'Table', area: 'Tasks' },
	'tasks.board': { parent: 'tasks', name: 'Board', area: 'Tasks' },
	'tasks.roadmap': { parent: 'tasks', name: 'Roadmap', area: 'Tasks' },
	'tasks.habits': { parent: 'tasks', name: 'Habits', area: 'Tasks' },
	'tasks.events': { parent: 'tasks', name: 'Events', area: 'Tasks' },
	'tasks.pinned': { parent: 'tasks', name: 'Pinned', area: 'Tasks' },
	'tasks.savedFilters': { parent: 'tasks', name: 'Saved filters', area: 'Tasks' },
	taskDetails: { parent: null, name: 'Task details window', area: 'Tasks' },
	postpone: { parent: null, name: 'Postpone', area: 'Tasks' },
	subtasks: { parent: null, name: 'Subtask progress', area: 'Tasks' },
	dependencies: { parent: null, name: 'Blocked-by', area: 'Tasks' },
	timeTracking: { parent: null, name: 'Time tracking', area: 'Tasks' },
	queryBlocks: { parent: null, name: 'Query blocks', area: 'Tasks' },
	journal: { parent: null, name: 'Journal', area: 'Journal' },
	'journal.ribbon': { parent: 'journal', name: 'Ribbon icon', area: 'Journal' },
	'journal.day': { parent: 'journal', name: 'Daily note', area: 'Journal' },
	'journal.week': { parent: 'journal', name: 'Weekly note', area: 'Journal' },
	'journal.month': { parent: 'journal', name: 'Monthly note', area: 'Journal' },
	'journal.quarter': { parent: 'journal', name: 'Quarterly note', area: 'Journal' },
	'journal.year': { parent: 'journal', name: 'Yearly note', area: 'Journal' },
	'journal.carryOver': { parent: 'journal', name: 'Carry-over', area: 'Journal' },
	'journal.carryOver.copy': { parent: 'journal.carryOver', name: 'Copy mode', area: 'Journal' },
	'journal.templater': { parent: 'journal', name: 'Templater', area: 'Journal' },
	reminders: { parent: null, name: 'Reminders', area: 'Reminders' },
	'reminders.notice': { parent: 'reminders', name: 'Notice in Obsidian', area: 'Reminders' },
	'reminders.desktop': { parent: 'reminders', name: 'Desktop notification', area: 'Reminders' },
	'reminders.ntfy': { parent: 'reminders', name: 'ntfy', area: 'Reminders' },
	'reminders.leadTime': { parent: 'reminders', name: 'Lead time', area: 'Reminders' },
	'reminders.escalation': { parent: 'reminders', name: 'Escalation', area: 'Reminders' },
	'reminders.digest': { parent: 'reminders', name: 'Upcoming digest', area: 'Reminders' },
	ai: { parent: null, name: 'Plan with AI', area: 'AI' },
	'ai.claudian': { parent: 'ai', name: 'Claudian', area: 'AI' },
	'ai.ohMyClaudian': { parent: 'ai', name: 'Oh My Claudian', area: 'AI' },
	'ai.copilot': { parent: 'ai', name: 'Copilot', area: 'AI' },
} as const satisfies Record<string, FeatureDef>;

export type FeatureId = keyof typeof FEATURES;
export type Features = Record<FeatureId, boolean>;

export const FEATURE_IDS = Object.keys(FEATURES) as FeatureId[];

export function defaultFeatures(): Features {
	return Object.fromEntries(FEATURE_IDS.map((id) => [id, true])) as Features;
}

/** On when its own switch and every parent's are on. */
export function isFeatureOn(features: Features, id: FeatureId): boolean {
	const parent = FEATURES[id].parent as FeatureId | null;
	return features[id] !== false && (parent === null || isFeatureOn(features, parent));
}

/** One row of the Features page. `parentOn` is false when a parent is off (the row is greyed out). */
export interface FeatureRow {
	id: FeatureId;
	name: string;
	area: FeatureArea;
	depth: number;
	parentOn: boolean;
}

function depthOf(id: FeatureId): number {
	const parent = FEATURES[id].parent as FeatureId | null;
	return parent === null ? 0 : 1 + depthOf(parent);
}

/** Every feature in tree order with its depth and whether its parent is on. */
export function featureTree(features: Features): FeatureRow[] {
	return FEATURE_IDS.map((id) => {
		const parent = FEATURES[id].parent as FeatureId | null;
		return { id, name: FEATURES[id].name, area: FEATURES[id].area, depth: depthOf(id), parentOn: parent === null || isFeatureOn(features, parent) };
	});
}

/** The tree grouped by area, in `FEATURE_AREAS` order; an area with no feature is left out. */
export function featureGroups(features: Features): { area: FeatureArea; rows: FeatureRow[] }[] {
	const rows = featureTree(features);
	return FEATURE_AREAS.map((area) => ({ area, rows: rows.filter((r) => r.area === area) })).filter((g) => g.rows.length > 0);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Saved switches over the defaults. `legacyReminders` is saved reminder settings from before the switches moved
 * here (`enabled`, `channels`, `leadTime.enabled`, `escalation.enabled`, `digest.enabled`); a switch not yet saved
 * takes its old value.
 */
export function normalizeFeatures(saved: unknown, legacyReminders?: unknown, legacyJournal?: unknown): Features {
	const out = defaultFeatures();
	// Carry-over used to be a mode 'show' | 'copy' | 'off'; 'off' is now the switch.
	if (isObj(legacyJournal) && legacyJournal.carryOver === 'off') out['journal.carryOver'] = false;
	if (isObj(legacyReminders)) {
		const r = legacyReminders;
		const ch = isObj(r.channels) ? r.channels : {};
		const old: Partial<Record<FeatureId, unknown>> = {
			reminders: r.enabled,
			'reminders.notice': ch.notice,
			'reminders.desktop': ch.desktop,
			'reminders.ntfy': ch.ntfy,
			'reminders.leadTime': isObj(r.leadTime) ? r.leadTime.enabled : undefined,
			'reminders.escalation': isObj(r.escalation) ? r.escalation.enabled : undefined,
			'reminders.digest': isObj(r.digest) ? r.digest.enabled : undefined,
		};
		for (const id of FEATURE_IDS) if (typeof old[id] === 'boolean') out[id] = old[id];
	}
	if (isObj(saved)) for (const id of FEATURE_IDS) if (typeof saved[id] === 'boolean') out[id] = saved[id];
	return out;
}
