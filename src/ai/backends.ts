/*
 * From AI Scheduler (https://github.com/racstan/claudian-scheduler, src/backends.ts; the same author and the same
 * PolyForm Noncommercial license). Copyright (c) 2026 racstan. Trimmed to what yearplan needs: detect an installed
 * Backend, send one prompt, read the reply.
 *
 * Thin Obsidian adapter. The Backends are driven through their plugin internals with duck-typed guards: yearplan never
 * calls an AI provider itself and holds no API keys.
 */
import { Platform, type App } from 'obsidian';
import {
	BACKEND_INFO,
	claudianErrorFromReply,
	claudianModels,
	contentFromMessage,
	errorText,
	parseProfileValue,
	type BackendId,
	type ClaudianSettings,
	type ModelOption,
} from './backend-core';

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
	let timer = 0;
	const timeout = new Promise<never>((_, reject) => {
		timer = window.setTimeout(() => reject(new Error(message)), ms);
	});
	return Promise.race([promise, timeout]).finally(() => window.clearTimeout(timer));
}

export const AGENT_TIMEOUT_MS = 10 * 60 * 1000;
const TIMEOUT_TEXT = `The AI did not answer within ${AGENT_TIMEOUT_MS / 60000} minutes.`;

interface ClaudianTab {
	id: string;
	conversationId?: string;
	isStreaming?: boolean;
	state?: { isStreaming?: boolean; error?: unknown; messages?: unknown[] };
	controllers?: {
		inputController?: {
			sendMessage?: (payload: { content: string; turnRequestOverride?: Record<string, unknown> }) => Promise<unknown>;
			cancelStreaming?: () => void;
		};
	};
}

interface ClaudianTabManager {
	getAllTabs?: () => ClaudianTab[];
	getTabBarItems?: () => Array<{ id: string; isWorking?: boolean; isStreaming?: boolean }>;
	getTab?: (id: string) => ClaudianTab | null;
	getActiveTab?: () => ClaudianTab | null;
	getActiveTabId?: () => string;
	activeTabId?: string;
	isTabWorking?: (id: string) => boolean;
	openConversation?: (id: string, options: { preferNewTab: boolean; activate: boolean }) => Promise<void>;
	switchToTab?: (id: string) => Promise<void>;
}

interface ClaudianView {
	getTabManager?: () => ClaudianTabManager | null;
	tabManager?: ClaudianTabManager | null;
	getActiveTab?: () => ClaudianTab | null;
}

interface ClaudianConversation {
	id?: string;
	messages?: unknown[];
}

interface ClaudianHost {
	getAllViews?: () => ClaudianView[];
	getConversationSync?: (id: string) => ClaudianConversation | null;
	createConversation?: (options: { providerId: string; selectedModel?: string }) => Promise<ClaudianConversation>;
	renameConversation?: (id: string, name: string) => Promise<void>;
}

interface ClaudianPlugin extends ClaudianHost {
	/** Claudian 2.3.2x keeps the conversation and view functions here. */
	chatHost?: ClaudianHost;
	manifest?: { id?: string };
	activateView?: () => Promise<void>;
	settings?: ClaudianSettings;
	providerHost?: { settings?: ClaudianSettings };
}

interface CopilotChatManager {
	sendMessage?: (prompt: string, context: { notes: unknown[]; urls: unknown[]; folders: string[]; selectedTextContexts: unknown[]; webTabs: unknown[] }, chainName?: string, flag1?: boolean, flag2?: boolean) => Promise<string | number>;
	getLLMMessage?: (messageId: string | number) => unknown;
}

interface CopilotPlugin {
	/** Copilot 3.x. */
	chatManager?: CopilotChatManager;
	/** Copilot 4.x wraps its chat manager here, with the same sendMessage/getLLMMessage. */
	chatUIState?: CopilotChatManager;
	chainOwner?: {
		getCurrentChainManager?: () => {
			runChain?: (llmMessage: unknown, abort: AbortController, onStream: (m: unknown) => void, onDone: (m: unknown) => void, options: { debug: boolean }) => Promise<unknown>;
		} | null;
	};
}

function registry(app: App): Record<string, unknown> {
	return (app as unknown as { plugins?: { plugins?: Record<string, unknown> } }).plugins?.plugins ?? {};
}

/** The Backend's plugin object when it is installed and enabled. */
function backendPlugin(app: App, backend: BackendId): unknown {
	const plugins = registry(app);
	const id = BACKEND_INFO[backend].pluginIds.find((candidate) => plugins[candidate]);
	return id ? plugins[id] : null;
}

/** Whether the Backend's plugin is installed and enabled and can run on this device. */
export function isBackendInstalled(app: App, backend: BackendId): boolean {
	if (BACKEND_INFO[backend].desktopOnly && !Platform.isDesktopApp) return false;
	return backendPlugin(app, backend) !== null;
}

/* ---------------- Claudian and Oh My Claudian ---------------- */

function claudianHost(plugin: ClaudianPlugin): ClaudianHost {
	if (typeof plugin.createConversation === 'function') return plugin;
	return plugin.chatHost && typeof plugin.chatHost.createConversation === 'function' ? plugin.chatHost : plugin;
}

function claudianViews(app: App, backend: BackendId, plugin: ClaudianPlugin): ClaudianView[] {
	const host = claudianHost(plugin);
	if (typeof plugin.getAllViews === 'function') return plugin.getAllViews();
	if (typeof host.getAllViews === 'function') return host.getAllViews();
	return app.workspace.getLeavesOfType(BACKEND_INFO[backend].viewType).map((leaf) => leaf.view as unknown as ClaudianView);
}

function tabManager(view: ClaudianView | null): ClaudianTabManager | null {
	if (!view) return null;
	return typeof view.getTabManager === 'function' ? view.getTabManager() : (view.tabManager ?? null);
}

/** The chat view, opened (and waited for) when it is not open yet. */
async function claudianView(app: App, backend: BackendId, plugin: ClaudianPlugin): Promise<ClaudianView | null> {
	let views = claudianViews(app, backend, plugin);
	if (!views.length) {
		try {
			if (typeof plugin.activateView === 'function') await plugin.activateView();
			else {
				const id = plugin.manifest?.id ?? BACKEND_INFO[backend].pluginIds[0];
				(app as unknown as { commands?: { executeCommandById?: (id: string) => boolean } }).commands?.executeCommandById?.(`${id}:open-view`);
			}
		} catch {
			/* it may already be opening */
		}
		await sleep(1200);
	}
	for (let attempt = 0; attempt < 6; attempt++) {
		views = claudianViews(app, backend, plugin);
		if (views[0] && tabManager(views[0])) return views[0];
		await sleep(500);
	}
	return views[0] ?? null;
}

function activeTab(view: ClaudianView, manager: ClaudianTabManager): ClaudianTab | null {
	if (typeof view.getActiveTab === 'function') return view.getActiveTab();
	return typeof manager.getActiveTab === 'function' ? manager.getActiveTab() : null;
}

function firstTab(manager: ClaudianTabManager): ClaudianTab | null {
	const tabs = typeof manager.getAllTabs === 'function' ? manager.getAllTabs() : [];
	if (tabs.length) return tabs[0] ?? null;
	const item = typeof manager.getTabBarItems === 'function' ? manager.getTabBarItems()[0] : undefined;
	return item && typeof manager.getTab === 'function' ? manager.getTab(item.id) : null;
}

function tabIsBusy(manager: ClaudianTabManager, tab: ClaudianTab): boolean {
	const item = typeof manager.getTabBarItems === 'function' ? manager.getTabBarItems().find((c) => c.id === tab.id) : undefined;
	const working = typeof manager.isTabWorking === 'function' ? manager.isTabWorking(tab.id) : false;
	return Boolean(working || tab.state?.isStreaming || tab.isStreaming || item?.isWorking || item?.isStreaming);
}

async function waitForIdle(manager: ClaudianTabManager, tab: ClaudianTab, name: string, signal?: AbortSignal): Promise<void> {
	const started = Date.now();
	while (tabIsBusy(manager, tab)) {
		if (signal?.aborted) throw new Error('Cancelled.');
		if (tab.state?.error) throw new Error(`${name} reported an error: ${errorText(tab.state.error)}`);
		if (Date.now() - started > AGENT_TIMEOUT_MS) throw new Error(TIMEOUT_TEXT);
		await sleep(1000);
	}
	if (tab.state?.error) throw new Error(`${name} reported an error: ${errorText(tab.state.error)}`);
}

function tabMessages(plugin: ClaudianPlugin, tab: ClaudianTab): unknown[] {
	const direct = tab.state?.messages;
	if (Array.isArray(direct) && direct.length) return direct;
	const host = claudianHost(plugin);
	const conversation = tab.conversationId && typeof host.getConversationSync === 'function' ? host.getConversationSync(tab.conversationId) : null;
	return Array.isArray(conversation?.messages) ? conversation.messages : [];
}

function lastAssistantReply(messages: unknown[], beforeCount: number): string {
	const isAssistant = (m: unknown) => !!m && typeof m === 'object' && (m as { role?: unknown }).role === 'assistant';
	const fresh = messages.slice(Math.max(0, beforeCount)).filter(isAssistant);
	const pick = fresh.length ? fresh : messages.filter(isAssistant);
	return contentFromMessage(pick[pick.length - 1]).trim();
}

/** The models the Claudian-family Backend offers (its own model setup). */
export function backendModels(app: App, backend: BackendId): ModelOption[] {
	if (backend === 'copilot') return [];
	const plugin = backendPlugin(app, backend) as ClaudianPlugin | null;
	return claudianModels(plugin?.settings ?? plugin?.providerHost?.settings);
}

/** Claudian refuses a send while a fresh conversation is being set up; such a send never reached the AI and is retried. */
const SEND_ATTEMPTS = 3;

async function sendToClaudian(app: App, backend: BackendId, prompt: string, model: string, signal?: AbortSignal): Promise<string> {
	const name = BACKEND_INFO[backend].name;
	const plugin = backendPlugin(app, backend) as ClaudianPlugin | null;
	if (!plugin) throw new Error(`${name} is not installed or enabled.`);
	const view = await claudianView(app, backend, plugin);
	const manager = tabManager(view);
	if (!view || !manager) throw new Error(`${name} is installed but its chat view is not ready. Open ${name} once, then try again.`);

	// With a model chosen, a new conversation on that model; otherwise the first chat tab as it is.
	const profile = parseProfileValue(model);
	let target: ClaudianTab | null;
	if (profile) {
		const host = claudianHost(plugin);
		if (typeof host.createConversation !== 'function' || typeof manager.openConversation !== 'function') throw new Error(`${name} cannot start a conversation on the chosen model.`);
		const conversation = await host.createConversation({ providerId: profile.providerId, ...(profile.model ? { selectedModel: profile.model } : {}) });
		if (!conversation?.id) throw new Error(`${name} returned no conversation.`);
		try {
			await host.renameConversation?.(conversation.id, 'Yearplan - Plan with AI');
		} catch {
			/* cosmetic only */
		}
		await manager.openConversation(conversation.id, { preferNewTab: false, activate: true });
		await sleep(300);
		target = activeTab(view, manager);
	} else {
		target = firstTab(manager);
	}
	if (!target) throw new Error(`${name} has no chat tab open.`);
	await waitForIdle(manager, target, name, signal);
	const activeId = typeof manager.getActiveTabId === 'function' ? manager.getActiveTabId() : manager.activeTabId;
	if (activeId !== target.id && typeof manager.switchToTab === 'function') {
		await manager.switchToTab(target.id);
		await sleep(300);
	}
	const active = activeTab(view, manager) ?? target;
	const controller = active.controllers?.inputController;
	if (!controller || typeof controller.sendMessage !== 'function') throw new Error(`${name} input controller is unavailable.`);
	const cancel = () => {
		try {
			controller.cancelStreaming?.();
		} catch {
			/* best effort */
		}
	};
	for (let attempt = 1; ; attempt++) {
		if (signal?.aborted) throw new Error('Cancelled.');
		const before = tabMessages(plugin, active).length;
		signal?.addEventListener('abort', cancel, { once: true });
		try {
			await withTimeout(controller.sendMessage({ content: prompt, turnRequestOverride: { text: prompt } }), AGENT_TIMEOUT_MS, TIMEOUT_TEXT);
			await waitForIdle(manager, active, name, signal);
		} catch (error) {
			cancel();
			throw error;
		} finally {
			signal?.removeEventListener('abort', cancel);
		}
		await sleep(300);
		const messages = tabMessages(plugin, active);
		if (messages.length > before) {
			const reply = lastAssistantReply(messages, before);
			const failure = claudianErrorFromReply(reply);
			if (failure) throw new Error(`${name} reported an error: ${failure}`);
			return reply;
		}
		if (attempt >= SEND_ATTEMPTS) throw new Error(`${name} did not send the message. Try a message in ${name} directly to see its error, or choose another model.`);
		await sleep(1500 * attempt);
	}
}

/* ---------------- Copilot ---------------- */

function copilotChatApi(copilot: CopilotPlugin): CopilotChatManager | null {
	const usable = (api: CopilotChatManager | undefined) => !!api && typeof api.sendMessage === 'function' && typeof api.getLLMMessage === 'function';
	if (usable(copilot.chatManager)) return copilot.chatManager ?? null;
	if (usable(copilot.chatUIState)) return copilot.chatUIState ?? null;
	return null;
}

async function sendToCopilot(app: App, prompt: string, signal?: AbortSignal): Promise<string> {
	const copilot = backendPlugin(app, 'copilot') as CopilotPlugin | null;
	if (!copilot) throw new Error('Copilot is not installed or enabled.');
	const chat = copilotChatApi(copilot);
	const chain = copilot.chainOwner?.getCurrentChainManager?.() ?? null;
	if (!chat?.sendMessage || !chat.getLLMMessage || typeof chain?.runChain !== 'function') throw new Error('Copilot is installed, but its automation API is unavailable. Update Copilot and try again.');
	if (signal?.aborted) throw new Error('Cancelled.');
	const id = await chat.sendMessage(prompt, { notes: [], urls: [], folders: [], selectedTextContexts: [], webTabs: [] }, 'llm_chain', false, false);
	const llmMessage = chat.getLLMMessage(id);
	if (!llmMessage) throw new Error('Copilot did not prepare the message.');
	// Copilot streams the reply, then hands over the finished message; empty updates are ignored.
	let streamed = '';
	let finished = '';
	let failure = '';
	const abort = new AbortController();
	const forward = () => abort.abort();
	signal?.addEventListener('abort', forward, { once: true });
	let returned: unknown;
	try {
		returned = await withTimeout(
			chain.runChain(
				llmMessage,
				abort,
				(m) => {
					const text = typeof m === 'string' ? m : contentFromMessage(m);
					if (text) streamed = text;
				},
				(m) => {
					const text = contentFromMessage(m);
					if (!text) return;
					if ((m as { isErrorMessage?: boolean } | null)?.isErrorMessage) failure = text;
					else finished = text;
				},
				{ debug: false },
			),
			AGENT_TIMEOUT_MS,
			TIMEOUT_TEXT,
		);
	} catch (error) {
		abort.abort();
		const message = errorText(error);
		throw message === TIMEOUT_TEXT || signal?.aborted ? error : new Error(`Copilot reported an error: ${message}`);
	} finally {
		signal?.removeEventListener('abort', forward);
	}
	const reply = finished || (typeof returned === 'string' ? returned : '') || streamed;
	if (!reply.trim() && failure) throw new Error(`Copilot reported an error: ${failure}`);
	return reply.trim();
}

/* Sends share the Backend's chat and replies are read back as "the last assistant message", so they run one at a time. */
let queue: Promise<unknown> = Promise.resolve();

/** Sends `prompt` to the Backend and resolves with its reply text. `model` is a Claudian model (`profile:…`) or ''. */
export function sendToBackend(app: App, backend: BackendId, prompt: string, model: string, signal?: AbortSignal): Promise<string> {
	const send = () => {
		if (signal?.aborted) return Promise.reject(new Error('Cancelled.'));
		return backend === 'copilot' ? sendToCopilot(app, prompt, signal) : sendToClaudian(app, backend, prompt, model, signal);
	};
	const result = queue.then(send, send);
	queue = result.catch(() => undefined);
	return result;
}
