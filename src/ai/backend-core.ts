/*
 * From AI Scheduler (https://github.com/racstan/claudian-scheduler, src/backends.ts and src/util.ts; the same author
 * and the same PolyForm Noncommercial license). Copyright (c) 2026 racstan.
 *
 * Pure parts of the Backend adapters: which Backends exist, reading a reply out of a chat message, Claudian's model
 * list and error lines. No `obsidian` import.
 */

export type BackendId = 'claudian' | 'oh-my-claudian' | 'copilot';

export const BACKEND_IDS: readonly BackendId[] = ['claudian', 'oh-my-claudian', 'copilot'];

export const BACKEND_INFO: Record<BackendId, { name: string; pluginIds: string[]; viewType: string; githubUrl: string; desktopOnly: boolean }> = {
	// Claudian's published id is realclaudian; the old id is kept for development builds.
	claudian: { name: 'Claudian', pluginIds: ['realclaudian', 'claudian'], viewType: 'claudian-view', githubUrl: 'https://github.com/YishenTu/claudian', desktopOnly: true },
	'oh-my-claudian': { name: 'Oh My Claudian', pluginIds: ['oh-my-claudian'], viewType: 'oh-my-claudian-view', githubUrl: 'https://github.com/lee259/oh-my-claudian', desktopOnly: true },
	copilot: { name: 'Copilot', pluginIds: ['copilot', 'obsidian-copilot'], viewType: '', githubUrl: 'https://github.com/logancyang/obsidian-copilot', desktopOnly: false },
};

export function isBackendId(value: unknown): value is BackendId {
	return typeof value === 'string' && (BACKEND_IDS as readonly string[]).includes(value);
}

export function errorText(error: unknown): string {
	const message = (error as { message?: unknown } | null)?.message;
	return String(message || error);
}

/** The text of a chat message: a string `content`, a `message`, or the text parts of a content array. */
export function contentFromMessage(message: unknown): string {
	if (!message) return '';
	const record = message as { content?: unknown; message?: unknown };
	if (typeof record.content === 'string') return record.content;
	if (typeof record.message === 'string') return record.message;
	if (Array.isArray(record.content)) {
		return record.content.map((part) => (typeof part === 'string' ? part : ((part as { text?: string } | null)?.text ?? ''))).join('');
	}
	return '';
}

/**
 * Claudian reports provider/model failures inside the assistant message, as a line starting with "❌ **Error:**" (or a
 * reply that is just "**Error:** …"). Returns that error text, or null when the reply is a normal answer.
 */
export function claudianErrorFromReply(reply: string): string | null {
	const match = /(?:^|\n)\s*❌\s*\*\*Error:\*\*\s*([^\n]+)/.exec(reply) ?? /^\s*\*\*Error:\*\*\s*([^\n]+)/.exec(reply);
	return match ? match[1].trim() : null;
}

export interface ModelOption {
	/** `profile:<json>`, see `modelValue`. */
	value: string;
	label: string;
	providerId: string;
	model: string;
}

export interface ClaudianProviderConfig {
	enabled?: boolean;
	visibleModels?: string[] | null;
	selectedModels?: Array<{ label?: string; rawId?: string; encodedId?: string; id?: string }>;
	modelAliases?: Record<string, string>;
}

export interface ClaudianSettings {
	savedProviderModel?: Record<string, string>;
	lastSelectedChatModel?: { providerId?: string; model?: string };
	providerConfigs?: Record<string, ClaudianProviderConfig>;
}

const PROVIDER_NAMES: Record<string, string> = {
	claude: 'Claude',
	codex: 'Codex',
	grok: 'Grok',
	opencode: 'OpenCode',
	pi: 'Pi',
	acp: 'ACP',
	deepseek: 'DeepSeek',
	omp: 'Oh My Pi',
	cursor: 'Cursor',
};

export function providerName(providerId: string | null | undefined): string {
	return (providerId && PROVIDER_NAMES[providerId]) || providerId || 'Claudian';
}

export function modelValue(providerId: string, model: string | null | undefined): string {
	return `profile:${encodeURIComponent(JSON.stringify({ providerId, model: model ?? '' }))}`;
}

export function parseProfileValue(value: string | null | undefined): { providerId: string; model?: string } | null {
	if (!String(value ?? '').startsWith('profile:')) return null;
	try {
		const parsed: unknown = JSON.parse(decodeURIComponent(String(value).slice(8)));
		if (parsed && typeof parsed === 'object' && typeof (parsed as { providerId?: unknown }).providerId === 'string') {
			const rec = parsed as { providerId: string; model?: unknown };
			return { providerId: rec.providerId, model: typeof rec.model === 'string' && rec.model ? rec.model : undefined };
		}
		return null;
	} catch {
		return null;
	}
}

/** Claudian prefixes some providers' model ids in conversations (e.g. "opencode:<id>"). */
const MODEL_PREFIX: Record<string, string> = { opencode: 'opencode:', pi: 'pi:', omp: 'omp:', cursor: 'cursor:' };

/**
 * The models Claudian offers: the visible models of every enabled provider, falling back to its remembered choices
 * for older Claudian versions without provider configs.
 */
export function claudianModels(settings: ClaudianSettings | undefined): ModelOption[] {
	const out: ModelOption[] = [];
	const seen = new Set<string>();
	const add = (providerId: string, model: string, label: string) => {
		const value = modelValue(providerId, model);
		if (seen.has(value)) return;
		seen.add(value);
		out.push({ value, label: `${providerName(providerId)} / ${label}`, providerId, model });
	};
	const configs = settings?.providerConfigs;
	if (configs && typeof configs === 'object') {
		for (const [providerId, config] of Object.entries(configs)) {
			if (!config || config.enabled === false) continue;
			const selected = Array.isArray(config.selectedModels) ? config.selectedModels : [];
			const ids = Array.isArray(config.visibleModels) && config.visibleModels.length ? config.visibleModels : selected.map((m) => m.encodedId || m.rawId || m.id || '');
			for (const rawId of ids) {
				if (typeof rawId !== 'string' || !rawId.trim()) continue;
				const prefix = MODEL_PREFIX[providerId] ?? '';
				const model = prefix && !rawId.startsWith(prefix) ? `${prefix}${rawId}` : rawId;
				const details = selected.find((e) => [e.encodedId, e.rawId, e.id].includes(rawId));
				add(providerId, model, config.modelAliases?.[rawId]?.trim() || details?.label || rawId);
			}
		}
		if (out.length) return out;
	}
	const last = settings?.lastSelectedChatModel;
	if (last?.providerId) add(last.providerId, last.model ?? '', last.model || 'default model');
	for (const [providerId, model] of Object.entries(settings?.savedProviderModel ?? {})) add(providerId, model ?? '', model || 'default model');
	return out;
}
