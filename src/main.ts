import { Plugin } from 'obsidian';
import { TaskIndex } from './index/task-index';
import { DEFAULT_SETTINGS, YearplanSettingTab, type YearplanSettings } from './settings';

export default class YearplanPlugin extends Plugin {
	settings: YearplanSettings = { ...DEFAULT_SETTINGS };
	index = new TaskIndex(this.app, this);

	async onload(): Promise<void> {
		await this.loadSettings();
		this.addSettingTab(new YearplanSettingTab(this.app, this));
		this.index.start();
	}

	async loadSettings(): Promise<void> {
		this.settings = { ...DEFAULT_SETTINGS, ...((await this.loadData()) as Partial<YearplanSettings> | null) };
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
