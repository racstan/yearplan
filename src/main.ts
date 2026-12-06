import { Plugin } from 'obsidian';
import { TaskIndex } from './index/task-index';
import { registerCarryOverBlock } from './journal/carry-over-block';
import { Journal } from './journal/journal';
import { VIEW_TYPE_YEARPLAN, YearplanView } from './views/yearplan-view';
import { DEFAULT_SETTINGS, mergeSettings, YearplanSettingTab, type YearplanSettings } from './settings';

export default class YearplanPlugin extends Plugin {
	settings: YearplanSettings = { ...DEFAULT_SETTINGS };
	index = new TaskIndex(this.app, this);
	journal = new Journal(this.app, this);

	async onload(): Promise<void> {
		await this.loadSettings();
		this.addSettingTab(new YearplanSettingTab(this.app, this));
		this.index.start();
		this.journal.start();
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
		await this.saveData(this.settings);
	}
}
