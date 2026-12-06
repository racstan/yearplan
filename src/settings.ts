import { App, PluginSettingTab, Setting } from 'obsidian';
import type YearplanPlugin from './main';

export interface YearplanSettings {
	/** The Year the planner centres on; 0 means the current calendar year. */
	focusYear: number;
}

export const DEFAULT_SETTINGS: YearplanSettings = {
	focusYear: 0,
};

/** The Year in focus: the chosen one, or the current calendar year. */
export function focusYear(settings: YearplanSettings, now: Date = new Date()): number {
	return settings.focusYear > 0 ? settings.focusYear : now.getFullYear();
}

export class YearplanSettingTab extends PluginSettingTab {
	constructor(app: App, private readonly plugin: YearplanPlugin) {
		super(app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName('Focus year')
			.setDesc('The year the planner centres on. Leave empty to follow the current year.')
			.addText(text => text
				.setPlaceholder(String(new Date().getFullYear()))
				.setValue(this.plugin.settings.focusYear > 0 ? String(this.plugin.settings.focusYear) : '')
				.onChange(async value => {
					const year = Number.parseInt(value, 10);
					this.plugin.settings.focusYear = Number.isFinite(year) && year > 1900 ? year : 0;
					await this.plugin.saveSettings();
				}));
	}
}
