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
import { buildDigest, catchUp, reminderMoments, taskKey, type ReminderMoment, type ReminderParts } from './schedule';
import { isFeatureOn, type FeatureId } from '../features';

export interface ReminderState {
	/** ms of the last tick. */
	lastRun: number | null;
	/** What is queued on ntfy: sequence ID → time and content hash. */
	ntfyQueue: QueueState;
	/** The ntfy server and topic the queue was made on; when they change, the old queue is cancelled there. */
	ntfyTarget: { server: string; topic: string } | null;
	/** Moments already delivered locally ('<ms>|<key>'), pruned after 2 days. */
	fired: string[];
}

const TICK_MS = 30_000;
const SYNC_MS = 300_000;
const CHANGE_DEBOUNCE_MS = 10_000;
/** ntfy's default burst is 60 requests per visitor, then one per 5 s; stay well under it. */
const MAX_CALLS = 30;
const ERROR_NOTICE_MS = 3_600_000;

export function readReminderState(raw: unknown): ReminderState {
	const state: ReminderState = { lastRun: null, ntfyQueue: {}, ntfyTarget: null, fired: [] };
	if (typeof raw !== 'object' || raw === null) return state;
	const r = raw as Record<string, unknown>;
	if (typeof r.lastRun === 'number' && Number.isFinite(r.lastRun)) state.lastRun = r.lastRun;
	const t = r.ntfyTarget as { server?: unknown; topic?: unknown } | null | undefined;
	if (t && typeof t.server === 'string' && typeof t.topic === 'string') state.ntfyTarget = { server: t.server, topic: t.topic };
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
	state: ReminderState = { lastRun: null, ntfyQueue: {}, ntfyTarget: null, fired: [] };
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

	/** A feature switch (off when reminders as a whole are off). */
	private on(id: FeatureId): boolean {
		return isFeatureOn(this.plugin.settings.features, id);
	}

	private parts(): ReminderParts {
		return { leadTime: this.on('reminders.leadTime'), escalation: this.on('reminders.escalation'), digest: this.on('reminders.digest') };
	}

	private moments(from: Date, to: Date, now: Date): ReminderMoment[] {
		return reminderMoments(this.plugin.index.store.all(), this.s, from, to, now, this.parts());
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
		if (this.on('reminders')) {
			const from = new Date(now.getTime() - s.catchUpHours * 3_600_000);
			const to = new Date(now.getTime() + 1);
			const all = this.moments(from, to, now);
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
		if (!this.on('reminders')) return;
		let delivered = false;
		const ms = this.moments(from, new Date(now.getTime() + 1), now);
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
		if (this.on('reminders.notice')) this.showNotice(m, body);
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
		if (!Platform.isDesktopApp || !this.on('reminders.desktop') || typeof window.Notification === 'undefined') return;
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
		if (!this.on('taskDetails')) {
			void this.actions.open(current, true);
			return;
		}
		openTaskDetails(this.app, current, this.actions, this.s.defaultTime, true, {
			tasks: this.plugin.index.store.all(),
			postpone: this.on('postpone'),
			subtasks: this.on('subtasks'),
			dependencies: this.on('dependencies'),
			timeTracking: this.on('timeTracking'),
			pinned: this.on('tasks.pinned'),
		});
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
		await this.leaveOldTarget(now);
		const state = this.state.ntfyQueue;
		const on = this.on('reminders.ntfy') && s.ntfy.topic !== '';
		let publish: ReminderMoment[] = [];
		let cancel: string[];
		let next: QueueState;
		if (on) {
			const wanted = this.moments(now, new Date(now.getTime() + s.ntfy.horizonHours * 3_600_000), now);
			({ publish, cancel, next } = planSync(state, wanted, now, s.ntfy.horizonHours));
		} else {
			if (Object.keys(state).length === 0) return;
			cancel = s.ntfy.topic === '' ? [] : Object.keys(state).filter((id) => state[id].at > now.getTime());
			next = {};
		}
		// Apply each call to the saved queue as it succeeds, so a failure (429, offline) keeps what was done
		// and the next sync only does the rest.
		const client = ntfyClientFor(s);
		const done: QueueState = { ...state };
		const save = () => {
			this.state.ntfyQueue = done;
			this.state.ntfyTarget = Object.keys(done).length > 0 ? { server: s.ntfy.server, topic: s.ntfy.topic } : null;
			this.persist();
		};
		let calls = 0;
		try {
			for (const id of cancel) {
				if (calls >= MAX_CALLS) break;
				await client.cancel(id);
				delete done[id];
				calls++;
			}
			for (const m of publish) {
				if (calls >= MAX_CALLS) break;
				await client.publish(
					{ sequenceId: m.key, title: m.title, message: m.body, priority: m.priority, tags: [tagFor(m)], click: this.click(m), at: m.at },
					now,
				);
				done[m.key] = next[m.key];
				calls++;
			}
			// Entries neither wanted nor cancellable any more (their time has passed) are dropped.
			for (const id of Object.keys(done)) if (!(id in next) && !cancel.includes(id)) delete done[id];
		} finally {
			save();
		}
	}

	/** After the server or topic changed: cancel what is still queued on the old one (best effort) and start afresh. */
	private async leaveOldTarget(now: Date): Promise<void> {
		const old = this.state.ntfyTarget;
		const s = this.s;
		if (!old || (old.server === s.ntfy.server && old.topic === s.ntfy.topic)) return;
		const client = ntfyClientFor(s, old);
		const future = Object.keys(this.state.ntfyQueue).filter((id) => this.state.ntfyQueue[id].at > now.getTime()).slice(0, MAX_CALLS);
		for (const id of future) {
			try {
				await client.cancel(id);
			} catch {
				// The old server may be gone; its queued messages then arrive there or nowhere.
			}
		}
		this.state.ntfyQueue = {};
		this.state.ntfyTarget = null;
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
		if (this.on('reminders.ntfy') && this.s.ntfy.topic !== '') {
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
		if (!this.on('reminders.ntfy') || s.ntfy.topic === '') {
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
