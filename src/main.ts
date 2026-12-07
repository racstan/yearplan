import { Plugin } from 'obsidian';
import { AiPlanner } from './ai/ai-service';
import { PlanWithAiModal } from './ai/plan-modal';
import { EventsHub } from './events/calendar-links';
import type { FeatureId } from './features';
import { TaskIndex } from './index/task-index';
import { registerCarryOverBlock } from './journal/carry-over-block';
import { Journal } from './journal/journal';
import { registerQueryBlock } from './query/query-block';
import { ReminderService } from './reminders/reminder-service';
import { TASK_VIEWS } from './task-views/task-views';
import { TimeStatus } from './views/time-status';
import { VIEW_TYPE_YEARPLAN, YearplanView } from './views/yearplan-view';
import { DEFAULT_SETTINGS, isEnabled, mergeSettings, YearplanSettingTab, type YearplanSettings } from './settings';

export default class YearplanPlugin extends Plugin {
	settings: YearplanSettings = { ...DEFAULT_SETTINGS };
	index = new TaskIndex(this.app, this);
	journal = new Journal(this.app, this);
	events = new EventsHub(this.app);
	reminders: ReminderService | null = null;
	/** 'HH:mm' for date-only Reminders; the view reads it through ViewHost. */
	reminderTime = (): string => this.settings.reminders.defaultTime;
	remindersOn = (): boolean => isEnabled(this.settings, 'reminders');
	timeStatus = new TimeStatus(this);
	ai = new AiPlanner(this);
	/** Whether Plan with AI shows: switched on and a Backend installed. The view reads it through ViewHost. */
	aiAvailable = (): boolean => this.ai.isAvailable();
	/** Opens the Plan with AI window. */
	planWithAi = (request = ''): void => {
		if (this.ai.isAvailable()) new PlanWithAiModal(this.app, this.ai, request).open();
	};
	/** Redraw callbacks of open ```yearplan blocks; `applyFeatures` calls them. */
	queryBlocks = new Set<() => void>();
	private viewRibbon: HTMLElement | null = null;
	private journalRibbon: HTMLElement | null = null;

	/** A command that is hidden (checkCallback answers false) while its feature is off. */
	private featureCommand(id: string, name: string, feature: FeatureId, run: () => void | Promise<unknown>): void {
		this.addCommand({
			id,
			name,
			checkCallback: (checking) => {
				if (!isEnabled(this.settings, feature)) return false;
				if (!checking) void run();
				return true;
			},
		});
	}

	async onload(): Promise<void> {
		await this.loadSettings();
		this.addSettingTab(new YearplanSettingTab(this.app, this));
		this.index.start();
		this.journal.start();
		this.reminders = new ReminderService(this.app, this);
		await this.reminders.start();
		// Commands of a feature that is off are hidden (checkCallback answers false).
		this.addCommand({
			id: 'send-digest',
			name: 'Send upcoming digest now',
			checkCallback: (checking) => {
				if (!isEnabled(this.settings, 'reminders.digest')) return false;
				if (!checking) void this.reminders?.sendDigestNow();
				return true;
			},
		});
		this.addCommand({
			id: 'sync-ntfy',
			name: 'Sync reminders with ntfy now',
			checkCallback: (checking) => {
				if (!isEnabled(this.settings, 'reminders.ntfy')) return false;
				if (!checking) void this.reminders?.syncNow();
				return true;
			},
		});
		registerCarryOverBlock(this);
		registerQueryBlock(this);
		this.registerView(VIEW_TYPE_YEARPLAN, (leaf) => new YearplanView(leaf, this));
		this.featureCommand('open-view', 'Open Yearplan', 'view', () => this.activateView());
		this.featureCommand('clock-out', 'Clock out of the running task', 'timeTracking', () => this.timeStatus.clockOut());
		this.register(this.index.onChange(() => this.timeStatus.sync()));
		this.addCommand({
			id: 'plan-with-ai',
			name: 'Plan with AI',
			checkCallback: (checking) => {
				if (!this.ai.isAvailable()) return false;
				if (!checking) this.planWithAi();
				return true;
			},
		});
		// Backend plugins may load after this one: redraw once all are loaded so the Plan with AI button shows.
		this.app.workspace.onLayoutReady(() => this.refreshViews());
		this.featureCommand('quick-capture', 'Quick capture task', 'view.quickCapture', async () => (await this.activateView())?.capture());
		for (const v of TASK_VIEWS) {
			this.addCommand({
				id: `open-task-view-${v.id}`,
				name: `Open task view: ${v.name}`,
				checkCallback: (checking) => {
					if (!isEnabled(this.settings, v.featureId)) return false;
					if (!checking) void this.activateView().then((view) => view?.openTaskView(v.id));
					return true;
				},
			});
		}
		this.applyFeatures();
	}

	/** Opens Obsidian's settings on Yearplan's tab. */
	openSettings(): void {
		const setting = (this.app as unknown as { setting?: { open(): void; openTabById(id: string): void } }).setting;
		if (!setting) return;
		setting.open();
		setting.openTabById(this.manifest.id);
	}

	/**
	 * Applies the feature switches now, with no reload: ribbon icons added or removed, open views redrawn (or closed
	 * when the view is off), reminder work synced. Commands and menus read the switches themselves. Call after every
	 * switch change.
	 */
	applyFeatures(): void {
		const sync = (icon: HTMLElement | null, on: boolean, add: () => HTMLElement): HTMLElement | null => {
			if (on && !icon) return add();
			if (!on && icon) icon.remove();
			return on ? icon : null;
		};
		this.viewRibbon = sync(this.viewRibbon, isEnabled(this.settings, 'view.ribbon'), () =>
			this.addRibbonIcon('calendar-range', 'Open Yearplan', () => void this.activateView()),
		);
		this.journalRibbon = sync(this.journalRibbon, isEnabled(this.settings, 'journal.ribbon'), () =>
			this.addRibbonIcon('calendar-days', "Open today's Daily note", () => void this.journal.openPeriodicNote('day')),
		);
		if (!isEnabled(this.settings, 'tasks.events')) this.events.forget();
		if (!isEnabled(this.settings, 'view')) this.app.workspace.detachLeavesOfType(VIEW_TYPE_YEARPLAN);
		else this.refreshViews();
		this.reminders?.resync();
		this.timeStatus.sync();
		for (const redraw of this.queryBlocks) redraw();
	}

	/** Redraws open Yearplan views, after a feature switch changed what they show. */
	refreshViews(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_YEARPLAN)) {
			if (leaf.view instanceof YearplanView) leaf.view.render();
		}
	}

	/** After calendar links changed: redraws open views, reading the calendars when the Events view is showing. */
	reloadEvents(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_YEARPLAN)) {
			if (leaf.view instanceof YearplanView) leaf.view.loadEvents(false);
		}
	}

	/** Reveals the yearplan view, opening it in a new tab when there is none. */
	async activateView(): Promise<YearplanView | null> {
		if (!isEnabled(this.settings, 'view')) return null;
		const { workspace } = this.app;
		let leaf = workspace.getLeavesOfType(VIEW_TYPE_YEARPLAN)[0];
		if (!leaf) {
			leaf = workspace.getLeaf('tab');
			await leaf.setViewState({ type: VIEW_TYPE_YEARPLAN, active: true });
		}
		workspace.setActiveLeaf(leaf, { focus: true });
		return leaf.view instanceof YearplanView ? leaf.view : null;
	}

	async loadSettings(): Promise<void> {
		this.settings = mergeSettings((await this.loadData()) as Partial<YearplanSettings> | null);
	}

	async saveSettings(): Promise<void> {
		// One data object: the settings plus the reminder service's runtime state, so neither wipes the other.
		await this.saveData({ ...this.settings, reminderState: this.reminders?.state });
	}
}
