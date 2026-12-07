import { App, Platform, PluginSettingTab, Setting } from 'obsidian';
import { inheritedFor } from './journal/config';
import { defaultJournalSettings, normalizeJournalSettings, type CarryOverMode, type JournalSettings } from './journal/journal-settings';
import { DEFAULT_FORMATS, PERIODS, PERIOD_NAMES, type Period } from './journal/period';
import { defaultFeatures, featureGroups, isFeatureOn, normalizeFeatures, type FeatureId, type Features } from './features';
import type YearplanPlugin from './main';
import { defaultReminderSettings, normalizeReminderSettings, type ReminderSettings } from './reminders/reminder-settings';
import { displayReminderSettings } from './reminders/reminder-settings-tab';
import { defaultViewState, normalizeViewState, type ViewState } from './views/view-state';

export interface YearplanSettings {
	/** The Year the planner centres on; 0 means the current calendar year. */
	focusYear: number;
	journal: JournalSettings;
	/** The yearplan view's remembered state. */
	view: ViewState;
	/** Reminder rules and ntfy. */
	reminders: ReminderSettings;
	/** On/off switch per feature (src/features.ts); off hides the feature and stops its work. */
	features: Features;
}

export const DEFAULT_SETTINGS: YearplanSettings = {
	focusYear: 0,
	journal: defaultJournalSettings(),
	reminders: defaultReminderSettings(),
	features: defaultFeatures(),
	view: defaultViewState(),
};

/** Saved data merged over the defaults (nested journal settings are filled in too). */
export function mergeSettings(saved: Partial<YearplanSettings> | null | undefined): YearplanSettings {
	return {
		...DEFAULT_SETTINGS,
		...saved,
		journal: normalizeJournalSettings(saved?.journal),
		view: normalizeViewState(saved?.view),
		reminders: normalizeReminderSettings(saved?.reminders),
		features: normalizeFeatures(saved?.features, saved?.reminders, saved?.journal),
	};
}

/** Whether a feature is on (its own switch and its parents'). */
export function isEnabled(settings: Pick<YearplanSettings, 'features'>, id: FeatureId): boolean {
	return isFeatureOn(settings.features, id);
}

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

		this.displayFeatures(containerEl);
		if (isEnabled(this.plugin.settings, 'journal')) this.displayJournal(containerEl);
		displayReminderSettings(containerEl, this.plugin, () => this.redraw());
	}

	/** Redraws the tab in place (a switch shows or hides settings), keeping the scroll position. */
	private redraw(): void {
		const top = this.containerEl.scrollTop;
		this.display();
		this.containerEl.scrollTop = top;
	}

	/** One switch per feature, grouped by area; a child is indented and greyed out while its parent is off. */
	private displayFeatures(containerEl: HTMLElement): void {
		const { settings } = this.plugin;
		new Setting(containerEl).setName('Features').setDesc('Turn parts of Yearplan on or off. An off feature hides all its buttons, commands and settings and stops its work.').setHeading();
		for (const { area, rows } of featureGroups(settings.features)) {
			new Setting(containerEl).setName(area).setHeading().settingEl.addClass('yearplan-feature-area');
			for (const row of rows) {
				if (row.id === 'reminders.desktop' && !Platform.isDesktopApp) continue;
				const setting = new Setting(containerEl).setName(row.name).addToggle((t) => {
					t.setValue(settings.features[row.id]).setDisabled(!row.parentOn).onChange(async (v) => {
						settings.features[row.id] = v;
						await this.plugin.saveSettings();
						this.plugin.applyFeatures();
						this.redraw();
					});
				});
				setting.settingEl.addClass('yearplan-feature');
				setting.settingEl.style.setProperty('--yearplan-feature-depth', String(row.depth));
				setting.settingEl.toggleClass('is-parent-off', !row.parentOn);
			}
		}
	}

	private displayJournal(containerEl: HTMLElement): void {
		const journal = this.plugin.settings.journal;
		new Setting(containerEl).setName('Journal').setHeading();

		if (isEnabled(this.plugin.settings, 'journal.carryOver')) {
			const copyOn = isEnabled(this.plugin.settings, 'journal.carryOver.copy');
			new Setting(containerEl)
				.setName('Carry-over')
				.setDesc(copyOn
					? "How earlier unfinished tasks reach today's Daily note: show them in a list without copying, or copy them into the new note."
					: "Earlier unfinished tasks are shown in a list in today's Daily note, without copying.")
				.addDropdown(dd => {
					dd.addOption('show', 'Show');
					if (copyOn) dd.addOption('copy', 'Copy into the new note');
					dd.setValue(copyOn ? journal.carryOver : 'show').onChange(async value => {
						journal.carryOver = value as CarryOverMode;
						await this.plugin.saveSettings();
					});
				});

			new Setting(containerEl)
				.setName('Carry-over lookback')
				.setDesc('How many days back to look for unfinished tasks in earlier Daily notes.')
				.addText(text => text
					.setValue(String(journal.lookbackDays))
					.onChange(async value => {
						const n = Number.parseInt(value, 10);
						if (!Number.isFinite(n) || n < 0) return;
						journal.lookbackDays = n;
						await this.plugin.saveSettings();
					}));
		}

		const host = this.app as unknown as {
			plugins?: { getPlugin?: (id: string) => { settings?: unknown } | null };
			internalPlugins?: { getPluginById?: (id: string) => { instance?: { options?: unknown } } | undefined };
		};
		const pn = host.plugins?.getPlugin?.('periodic-notes')?.settings;
		const core = host.internalPlugins?.getPluginById?.('daily-notes')?.instance?.options;
		for (const period of PERIODS) if (isEnabled(this.plugin.settings, `journal.${period}`)) this.displayPeriod(containerEl, period, pn, core);
	}

	private displayPeriod(containerEl: HTMLElement, period: Period, pn: unknown, core: unknown): void {
		const journal = this.plugin.settings.journal;
		const own = journal.periods[period];
		const inherited = inheritedFor(period, pn, core);
		const details = containerEl.createEl('details', { cls: 'yearplan-settings-section' });
		details.open = journal.openSections[period];
		details.addEventListener('toggle', () => {
			journal.openSections[period] = details.open;
			void this.plugin.saveSettings();
		});
		details.createEl('summary', { text: `${PERIOD_NAMES[period]} note` });

		if (period !== 'year') {
			new Setting(details)
				.setName('Enabled')
				.setDesc(inherited.enabled === undefined ? 'Inherit: on.' : `Inherit: ${inherited.enabled ? 'on' : 'off'} (from Periodic notes).`)
				.addDropdown(dd => dd
					.addOption('inherit', 'Inherit')
					.addOption('on', 'On')
					.addOption('off', 'Off')
					.setValue(own.enabled === null ? 'inherit' : own.enabled ? 'on' : 'off')
					.onChange(async value => {
						own.enabled = value === 'inherit' ? null : value === 'on';
						await this.plugin.saveSettings();
					}));
		}

		const text = (name: string, desc: string, key: 'folder' | 'format' | 'template', placeholder: string) =>
			new Setting(details).setName(name).setDesc(desc).addText(t => t
				.setPlaceholder(placeholder)
				.setValue(own[key])
				.onChange(async value => {
					own[key] = value.trim();
					await this.plugin.saveSettings();
				}));
		text('Folder', 'Leave empty to inherit.', 'folder', inherited.folder ?? '');
		text('Format', 'A moment date format; "/" makes subfolders. Leave empty to inherit.', 'format', inherited.format ?? DEFAULT_FORMATS[period]);
		text('Template', 'Path of a template note. Leave empty to inherit, or to use the built-in one.', 'template', inherited.template ?? '');
	}
}
