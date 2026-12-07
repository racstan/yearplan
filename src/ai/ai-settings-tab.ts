// The AI tab of the settings page: the Plan with AI switch, one switch per Backend with whether it is installed, the
// Backend and model to use, and how many Tasks the AI sees.
import { Platform, Setting } from 'obsidian';
import { isFeatureOn } from '../features';
import type YearplanPlugin from '../main';
import { featureSwitch } from '../settings-ui';
import { availableBackends, BACKEND_FEATURE, pickBackend } from './ai-settings';
import { BACKEND_IDS, BACKEND_INFO, type BackendId } from './backend-core';
import { backendModels, isBackendInstalled } from './backends';

export function displayAiSettings(el: HTMLElement, plugin: YearplanPlugin, redraw: () => void): void {
	const { settings } = plugin;
	featureSwitch(el, plugin, 'ai', 'Ask an AI to plan: it proposes new tasks, new dates and estimates, and you approve each change before anything is written. Uses Claudian, Oh My Claudian or Copilot; Yearplan holds no API keys.', redraw);
	if (!isFeatureOn(settings.features, 'ai')) return;

	const installed = (b: BackendId) => isBackendInstalled(plugin.app, b);
	for (const b of BACKEND_IDS) {
		const info = BACKEND_INFO[b];
		const status = info.desktopOnly && !Platform.isDesktopApp ? 'Works on desktop only.' : installed(b) ? 'Installed.' : `Not installed or not enabled. Get it from ${info.githubUrl}.`;
		featureSwitch(el, plugin, BACKEND_FEATURE[b], `Use the ${info.name} plugin. ${status}`, redraw);
	}

	const available = availableBackends(settings.features, installed);
	const backend = pickBackend(settings.ai.backend, available);
	if (!backend) {
		el.createEl('p', { cls: 'setting-item-description mod-warning', text: 'No AI plugin is ready: install and enable Claudian, Oh My Claudian or Copilot, and switch it on above. Until then Plan with AI stays hidden.' });
		return;
	}
	const save = async () => {
		await plugin.saveSettings();
		plugin.applyFeatures();
	};
	new Setting(el)
		.setName('AI plugin')
		.setDesc('The plugin that answers. The Plan with AI window can switch it too.')
		.addDropdown((d) => {
			for (const b of available) d.addOption(b, BACKEND_INFO[b].name);
			d.setValue(backend).onChange(async (v) => {
				settings.ai.backend = v as BackendId;
				await save();
				redraw();
			});
		});
	if (backend !== 'copilot') {
		const models = backendModels(plugin.app, backend);
		new Setting(el)
			.setName('Model')
			.setDesc(`Each plan starts a new ${BACKEND_INFO[backend].name} conversation on this model. "First chat tab" sends to that tab as it is.`)
			.addDropdown((d) => {
				d.addOption('', 'First chat tab');
				for (const m of models) d.addOption(m.value, m.label);
				if (settings.ai.model && !models.some((m) => m.value === settings.ai.model)) d.addOption(settings.ai.model, 'Saved model (not offered now)');
				d.setValue(settings.ai.model).onChange(async (v) => {
					settings.ai.model = v;
					await save();
				});
			});
	} else {
		el.createEl('p', { cls: 'setting-item-description', text: "Copilot answers with the model chosen in Copilot's own chat." });
	}
	new Setting(el)
		.setName('Tasks the AI sees')
		.setDesc('The most open tasks listed for the AI, those with the nearest dates first.')
		.addText((t) =>
			t.setValue(String(settings.ai.maxTasks)).onChange(async (v) => {
				const n = Number.parseInt(v, 10);
				if (!Number.isFinite(n) || n < 1 || n > 1000) return;
				settings.ai.maxTasks = n;
				await plugin.saveSettings();
			}),
		);
}
