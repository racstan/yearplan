import { Plugin } from 'obsidian';
import { TaskIndex } from './index/task-index';
import { registerCarryOverBlock } from './journal/carry-over-block';
import { Journal } from './journal/journal';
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
	}

	async loadSettings(): Promise<void> {
		this.settings = mergeSettings((await this.loadData()) as Partial<YearplanSettings> | null);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
