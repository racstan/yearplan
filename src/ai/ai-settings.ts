// Pure: settings of the AI feature and which Backends can be used. No `obsidian` import.
import { isFeatureOn, type FeatureId, type Features } from '../features';
import { BACKEND_IDS, isBackendId, type BackendId } from './backend-core';

export interface AiSettings {
	/** The Backend last chosen. */
	backend: BackendId;
	/** Claudian / Oh My Claudian model (`profile:…`); '' = the first chat tab as it is. */
	model: string;
	/** Most open Tasks listed in the prompt. */
	maxTasks: number;
}

export function defaultAiSettings(): AiSettings {
	return { backend: 'claudian', model: '', maxTasks: 200 };
}

export function normalizeAiSettings(saved: unknown): AiSettings {
	const out = defaultAiSettings();
	if (!saved || typeof saved !== 'object') return out;
	const s = saved as Record<string, unknown>;
	if (isBackendId(s.backend)) out.backend = s.backend;
	if (typeof s.model === 'string') out.model = s.model;
	if (typeof s.maxTasks === 'number' && Number.isFinite(s.maxTasks) && s.maxTasks >= 1) out.maxTasks = Math.min(1000, Math.round(s.maxTasks));
	return out;
}

/** The feature switch of each Backend. */
export const BACKEND_FEATURE: Record<BackendId, FeatureId> = {
	claudian: 'ai.claudian',
	'oh-my-claudian': 'ai.ohMyClaudian',
	copilot: 'ai.copilot',
};

/** Backends that are switched on and installed (`installed` answers for this device). */
export function availableBackends(features: Features, installed: (b: BackendId) => boolean): BackendId[] {
	return BACKEND_IDS.filter((b) => isFeatureOn(features, BACKEND_FEATURE[b]) && installed(b));
}

/** The chosen Backend when it is available, else the first available one, else null. */
export function pickBackend(chosen: BackendId, available: readonly BackendId[]): BackendId | null {
	return available.includes(chosen) ? chosen : (available[0] ?? null);
}
