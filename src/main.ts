import { Plugin } from 'obsidian';
import { TaskIndex } from './index/task-index';
import { registerCarryOverBlock } from './journal/carry-over-block';
import { Journal } from './journal/journal';
import { ReminderService } from './reminders/reminder-service';
import { VIEW_TYPE_YEARPLAN, YearplanView } from './views/yearplan-view';
import { DEFAULT_SETTINGS, isEnabled, mergeSettings, YearplanSettingTab, type YearplanSettings } from './settings';

export default class YearplanPlugin extends Plugin {
	settings: YearplanSettings = { ...DEFAULT_SETTINGS };
	index = new TaskIndex(this.app, this);
	journal = new Journal(this.app, this);
	reminders: ReminderService | null = null;
	/** 'HH:mm' for date-only Reminders; the view reads it through ViewHost. */
	reminderTime = (): string => this.settings.reminders.defaultTime;
	remindersOn = (): boolean => isEnabled(this.settings, 'reminders');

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
		this.registerView(VIEW_TYPE_YEARPLAN, (leaf) => new YearplanView(leaf, this));
		this.addRibbonIcon('calendar-range', 'Open Yearplan', () => void this.activateView());
		this.addCommand({ id: 'open-view', name: 'Open Yearplan', callback: () => void this.activateView() });
		this.addCommand({
			id: 'quick-capture',
			name: 'Quick capture task',
			callback: async () => (await this.activateView())?.capture(),
		});
	}

	/** Redraws open Yearplan views, after a feature switch changed what they show. */
	refreshViews(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_YEARPLAN)) {
			if (leaf.view instanceof YearplanView) leaf.view.render();
		}
	}

	/** Reveals the yearplan view, opening it in a new tab when there is none. */
	async activateView(): Promise<YearplanView | null> {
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
