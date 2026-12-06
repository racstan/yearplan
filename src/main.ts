import { Plugin } from 'obsidian';
import { DEFAULT_SETTINGS, YearplanSettingTab, type YearplanSettings } from './settings';

export default class YearplanPlugin extends Plugin {
	settings: YearplanSettings = { ...DEFAULT_SETTINGS };

	async onload(): Promise<void> {
		await this.loadSettings();
		this.addSettingTab(new YearplanSettingTab(this.app, this));
	}

	async loadSettings(): Promise<void> {
		this.settings = { ...DEFAULT_SETTINGS, ...((await this.loadData()) as Partial<YearplanSettings> | null) };
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
