// Pure: Yearplan is modular. Every feature has a switch in `settings.features` (on by default); off hides all its UI
// and stops its background work. A child feature is on only while its parent is on. Later goals add their ids here.

export const FEATURES = {
	reminders: { parent: null, name: 'Reminders' },
	'reminders.notice': { parent: 'reminders', name: 'Notice in Obsidian' },
	'reminders.desktop': { parent: 'reminders', name: 'Desktop notification' },
	'reminders.ntfy': { parent: 'reminders', name: 'ntfy' },
	'reminders.leadTime': { parent: 'reminders', name: 'Lead time' },
	'reminders.escalation': { parent: 'reminders', name: 'Escalation' },
	'reminders.digest': { parent: 'reminders', name: 'Upcoming digest' },
} as const satisfies Record<string, { parent: string | null; name: string }>;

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

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Saved switches over the defaults. `legacyReminders` is saved reminder settings from before the switches moved
 * here (`enabled`, `channels`, `leadTime.enabled`, `escalation.enabled`, `digest.enabled`); a switch not yet saved
 * takes its old value.
 */
export function normalizeFeatures(saved: unknown, legacyReminders?: unknown): Features {
	const out = defaultFeatures();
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
