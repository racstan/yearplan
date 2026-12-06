// Thin Obsidian adapter: delivers Reminder moments (notice, desktop notification) and keeps the ntfy queue in step.
// The scheduling itself is in schedule.ts and ntfy-queue.ts (pure). Runtime state lives in the plugin's data.json
// next to the settings, under `reminderState`; `YearplanPlugin.saveSettings` writes both in one object.
import { Notice, Platform, type App } from 'obsidian';
import type YearplanPlugin from '../main';
import { TaskActions } from '../views/task-actions';
import { openTaskDetails } from '../views/task-details';
import { ntfyClientFor } from './ntfy-http';
import { planSync, type QueueState } from './ntfy-queue';
import type { ReminderSettings } from './reminder-settings';
import { firedId, obsidianLink, pruneFired } from './reminder-text';
import { buildDigest, catchUp, reminderMoments, taskKey, type ReminderMoment } from './schedule';

export interface ReminderState {
	/** ms of the last tick. */
	lastRun: number | null;
	/** What is queued on ntfy: sequence ID → time and content hash. */
	ntfyQueue: QueueState;
	/** Moments already delivered locally ('<ms>|<key>'), pruned after 2 days. */
	fired: string[];
}

const TICK_MS = 30_000;
const SYNC_MS = 300_000;
const CHANGE_DEBOUNCE_MS = 10_000;
const MAX_CALLS = 50;
const ERROR_NOTICE_MS = 3_600_000;

export function readReminderState(raw: unknown): ReminderState {
	const state: ReminderState = { lastRun: null, ntfyQueue: {}, fired: [] };
	if (typeof raw !== 'object' || raw === null) return state;
	const r = raw as Record<string, unknown>;
	if (typeof r.lastRun === 'number' && Number.isFinite(r.lastRun)) state.lastRun = r.lastRun;
	if (Array.isArray(r.fired)) state.fired = r.fired.filter((f): f is string => typeof f === 'string');
	if (typeof r.ntfyQueue === 'object' && r.ntfyQueue !== null) {
		for (const [id, e] of Object.entries(r.ntfyQueue as Record<string, unknown>)) {
			const entry = e as { at?: unknown; hash?: unknown } | null;
			if (entry && typeof entry.at === 'number' && typeof entry.hash === 'string') state.ntfyQueue[id] = { at: entry.at, hash: entry.hash };
		}
	}
	return state;
}

const tagFor = (m: ReminderMoment): string => (m.kind === 'digest' ? 'calendar' : m.kind === 'escalation' ? 'warning' : 'bell');

export class ReminderService {
	state: ReminderState = { lastRun: null, ntfyQueue: {}, fired: [] };
	private readonly actions: TaskActions;
	private lastTick = Date.now();
	private lastSave = 0;
	private syncing = false;
	private syncAgain = false;
	private debounce: number | null = null;
	private lastErrorNotice = 0;
	private askedPermission = false;

	constructor(
		private readonly app: App,
		private readonly plugin: YearplanPlugin,
	) {
		this.actions = new TaskActions(app, plugin.journal);
	}

	private get s(): ReminderSettings {
		return this.plugin.settings.reminders;
	}

	async start(): Promise<void> {
		const data = (await this.plugin.loadData()) as { reminderState?: unknown } | null;
		this.state = readReminderState(data?.reminderState);
		this.lastTick = Date.now();
		this.plugin.registerInterval(window.setInterval(() => this.tick(), TICK_MS));
		this.plugin.registerInterval(window.setInterval(() => void this.sync(), SYNC_MS));
		this.plugin.register(this.plugin.index.onChange(() => this.resync(CHANGE_DEBOUNCE_MS)));
		this.plugin.register(() => {
			if (this.debounce !== null) window.clearTimeout(this.debounce);
		});
		this.app.workspace.onLayoutReady(() => void this.afterLayout());
	}

	private async afterLayout(): Promise<void> {
		await this.plugin.index.scan();
		this.runCatchUp();
		void this.sync();
	}

	/** Moments missed while Obsidian was closed, delivered once. */
	private runCatchUp(): void {
		const now = new Date();
		const s = this.s;
		if (s.enabled) {
			const from = new Date(now.getTime() - s.catchUpHours * 3_600_000);
			const to = new Date(now.getTime() + 1);
			const all = reminderMoments(this.plugin.index.store.all(), s, from, to, now);
			const last = this.state.lastRun === null ? null : new Date(this.state.lastRun);
			for (const m of catchUp(all, last, now, s.catchUpHours)) this.deliver(m, true);
		}
		this.state.lastRun = now.getTime();
		this.lastTick = now.getTime();
		this.persist();
	}

	private tick(): void {
		const now = new Date();
		const from = new Date(this.lastTick + 1);
		this.lastTick = now.getTime();
		if (!this.s.enabled) return;
		let delivered = false;
		const ms = reminderMoments(this.plugin.index.store.all(), this.s, from, new Date(now.getTime() + 1), now);
		for (const m of ms) delivered = this.deliver(m, false) || delivered;
		this.state.lastRun = now.getTime();
		if (delivered || now.getTime() - this.lastSave > SYNC_MS) this.persist();
	}

	private persist(): void {
		this.lastSave = Date.now();
		void this.plugin.saveSettings();
	}

	/** Delivers locally unless it already was; ntfy delivers on its own through the queue. */
	private deliver(m: ReminderMoment, missed: boolean): boolean {
		const id = firedId(m);
		if (this.state.fired.includes(id)) return false;
		this.state.fired = pruneFired([...this.state.fired, id], new Date());
		this.deliverLocal(m, missed);
		return true;
	}

	private deliverLocal(m: ReminderMoment, missed: boolean): void {
		const body = missed ? `${m.body} (missed)` : m.body;
		if (this.s.channels.notice) this.showNotice(m, body);
		this.showDesktop(m, body);
	}

	private showNotice(m: ReminderMoment, body: string): void {
		let notice: Notice | null = null;
		const fragment = createFragment((f) => {
			const box = f.createDiv();
			box.createEl('strong', { text: m.title });
			for (const line of body.split('\n')) box.createDiv({ text: line });
			box.addEventListener('click', () => {
				notice?.hide();
				this.open(m);
			});
		});
		notice = new Notice(fragment, 0);
	}

	private showDesktop(m: ReminderMoment, body: string): void {
		if (!Platform.isDesktopApp || !this.s.channels.desktop || typeof window.Notification === 'undefined') return;
		const show = (): void => {
			const n = new Notification(m.title, { body });
			n.onclick = () => {
				window.focus();
				n.close();
				this.open(m);
			};
		};
		if (Notification.permission === 'granted') show();
		else if (Notification.permission === 'default' && !this.askedPermission) {
			this.askedPermission = true;
			void Notification.requestPermission().then((p) => {
				if (p === 'granted') show();
			});
		}
	}

	/** A Task reminder opens the task details window (on the Task as it is now); the digest opens the view. */
	private open(m: ReminderMoment): void {
		if (!m.task) {
			void this.plugin.activateView();
			return;
		}
		const key = taskKey(m.task);
		const current = this.plugin.index.store.all().find((t) => taskKey(t) === key) ?? m.task;
		openTaskDetails(this.app, current, this.actions, this.s.defaultTime);
	}

	private click(m: ReminderMoment): string | undefined {
		return m.task ? obsidianLink(this.app.vault.getName(), m.task.path) : undefined;
	}

	/** Syncs with ntfy soon (debounced); called after settings change and when the index changes. */
	resync(delayMs = 2_000): void {
		if (this.debounce !== null) window.clearTimeout(this.debounce);
		this.debounce = window.setTimeout(() => {
			this.debounce = null;
			void this.sync();
		}, delayMs);
	}

	async sync(): Promise<void> {
		if (this.syncing) {
			this.syncAgain = true;
			return;
		}
		this.syncing = true;
		try {
			await this.doSync();
		} catch (e) {
			this.reportError(e);
		} finally {
			this.syncing = false;
			if (this.syncAgain) {
				this.syncAgain = false;
				this.resync(1_000);
			}
		}
	}

	private async doSync(): Promise<void> {
		const s = this.s;
		const now = new Date();
		const state = this.state.ntfyQueue;
		const on = s.enabled && s.channels.ntfy && s.ntfy.topic !== '';
		let publish: ReminderMoment[] = [];
		let cancel: string[];
		let next: QueueState;
		if (on) {
			const wanted = reminderMoments(this.plugin.index.store.all(), s, now, new Date(now.getTime() + s.ntfy.horizonHours * 3_600_000), now);
			({ publish, cancel, next } = planSync(state, wanted, now, s.ntfy.horizonHours));
		} else {
			if (Object.keys(state).length === 0) return;
			cancel = s.ntfy.topic === '' ? [] : Object.keys(state).filter((id) => state[id].at > now.getTime());
			next = {};
		}
		const client = ntfyClientFor(s);
		let calls = 0;
		for (const id of cancel) {
			if (calls >= MAX_CALLS) next[id] = state[id];
			else {
				await client.cancel(id);
				calls++;
			}
		}
		for (const m of publish) {
			if (calls >= MAX_CALLS) {
				if (state[m.key]) next[m.key] = state[m.key];
				else delete next[m.key];
				continue;
			}
			await client.publish(
				{ sequenceId: m.key, title: m.title, message: m.body, priority: m.priority, tags: [tagFor(m)], click: this.click(m), at: m.at },
				now,
			);
			calls++;
		}
		this.state.ntfyQueue = next;
		this.persist();
	}

	private reportError(e: unknown): void {
		const now = Date.now();
		if (now - this.lastErrorNotice < ERROR_NOTICE_MS) return;
		this.lastErrorNotice = now;
		let msg = e instanceof Error ? e.message : 'request failed';
		const token = this.s.ntfy.token;
		if (token) msg = msg.split(token).join('***');
		new Notice(`ntfy: ${msg}`);
	}

	/** Command: delivers the digest for now, locally and through ntfy without a delay. */
	async sendDigestNow(): Promise<void> {
		const now = new Date();
		const d = buildDigest(this.plugin.index.store.all(), this.s, now);
		if (!d) {
			new Notice('Nothing is due or scheduled in the coming weeks.');
			return;
		}
		this.deliverLocal(d, false);
		if (this.s.channels.ntfy && this.s.ntfy.topic !== '') {
			try {
				await ntfyClientFor(this.s).publish(
					{ sequenceId: d.key, title: d.title, message: d.body, priority: d.priority, tags: [tagFor(d)] },
					now,
				);
			} catch (e) {
				this.lastErrorNotice = 0;
				this.reportError(e);
			}
		}
	}

	/** Command: syncs with ntfy now and says how it went. */
	async syncNow(): Promise<void> {
		const s = this.s;
		if (!s.channels.ntfy || s.ntfy.topic === '') {
			new Notice('ntfy is off or has no topic. Set it up in the Yearplan settings.');
			return;
		}
		try {
			await this.doSync();
			new Notice('Reminders synced with ntfy.');
		} catch (e) {
			this.lastErrorNotice = 0;
			this.reportError(e);
		}
	}
}
