// Obsidian-facing helper shared by the settings tabs: one switch for a feature, bound to `settings.features`.
import { Setting } from 'obsidian';
import { FEATURES, type FeatureId } from './features';
import type YearplanPlugin from './main';

/**
 * A row with the switch for feature `id`. A change saves, applies live (`applyFeatures`) and redraws the page, so
 * the options below it show or hide. `name` defaults to the feature's name.
 */
export function featureSwitch(containerEl: HTMLElement, plugin: YearplanPlugin, id: FeatureId, desc: string, redraw: () => void, name?: string): Setting {
	const { features } = plugin.settings;
	return new Setting(containerEl)
		.setName(name ?? FEATURES[id].name)
		.setDesc(desc)
		.addToggle((t) =>
			t.setValue(features[id]).onChange(async (v) => {
				features[id] = v;
				await plugin.saveSettings();
				plugin.applyFeatures();
				redraw();
			}),
		);
}
