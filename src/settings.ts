import { App, Notice, PluginSettingTab, Setting } from 'obsidian';
import { defaultAiSettings, normalizeAiSettings, type AiSettings } from './ai/ai-settings';
import { displayAiSettings } from './ai/ai-settings-tab';
import { localDay } from './events/events-model';
import { inheritedFor } from './journal/config';
import { defaultJournalSettings, normalizeJournalSettings, type JournalSettings } from './journal/journal-settings';
import { DEFAULT_FORMATS, PERIODS, PERIOD_NAMES, type Period } from './journal/period';
import { defaultFeatures, isFeatureOn, normalizeFeatures, type FeatureId, type Features } from './features';
import type YearplanPlugin from './main';
import { defaultReminderSettings, normalizeReminderSettings, type ReminderSettings } from './reminders/reminder-settings';
import { displayReminderSettings } from './reminders/reminder-settings-tab';
import { SETTINGS_TABS, normalizeSettingsTab, type SettingsTabId } from './settings-tabs';
import { featureSwitch } from './settings-ui';
import { parseQuery } from './query/query';
import { normalizeSavedFilters, type SavedFilter } from './query/saved-filters';
import { defaultTaskViewOptions, normalizeTaskViewOptions, type TaskViewOptions } from './task-views/task-views';
import { VIEW_MODES, MODE_NAMES } from './views/calendar';
import { MAX_PERIOD_LENGTH, normalizeCustomPeriods, type CustomPeriodDef } from './views/custom-periods';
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
	/** Options of the task views (Upcoming days, Review stall days). */
	taskViews: TaskViewOptions;
	/** Custom periods (sprints) shown in the sidebar while the Custom periods switch is on. */
	customPeriods: CustomPeriodDef[];
	/** Saved filters (named query texts) shown in the sidebar while the Saved filters switch is on. */
	savedFilters: SavedFilter[];
	/** The settings tab last shown. */
	settingsTab: SettingsTabId;
	/** Plan with AI: Backend, model, how many Tasks the AI sees. */
	ai: AiSettings;
}

export const DEFAULT_SETTINGS: YearplanSettings = {
	focusYear: 0,
	journal: defaultJournalSettings(),
	reminders: defaultReminderSettings(),
	features: defaultFeatures(),
	view: defaultViewState(),
	taskViews: defaultTaskViewOptions(),
	customPeriods: [],
	savedFilters: [],
	settingsTab: 'general',
	ai: defaultAiSettings(),
};

/** Saved data merged over the defaults (nested journal settings are filled in too). */
export function mergeSettings(saved: Partial<YearplanSettings> | null | undefined): YearplanSettings {
	return {
		...DEFAULT_SETTINGS,
		...saved,
		journal: normalizeJournalSettings(saved?.journal),
		view: normalizeViewState(saved?.view),
		reminders: normalizeReminderSettings(saved?.reminders),
		taskViews: normalizeTaskViewOptions(saved?.taskViews),
		customPeriods: normalizeCustomPeriods(saved?.customPeriods),
		savedFilters: normalizeSavedFilters(saved?.savedFilters),
		features: normalizeFeatures(saved?.features, saved?.reminders, saved?.journal),
		ai: normalizeAiSettings(saved?.ai),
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

const PERIOD_DESC: Record<Period, string> = {
	day: 'Create and open Daily notes.',
	week: 'Create and open Weekly notes.',
	month: 'Create and open Monthly notes.',
	quarter: 'Create and open Quarterly notes.',
	year: 'Create and open Yearly notes.',
};

export class YearplanSettingTab extends PluginSettingTab {
	/** Whether the Journal "Advanced" section is open; kept across redraws. */
	private advancedOpen = false;

	constructor(app: App, private readonly plugin: YearplanPlugin) {
		super(app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		const current = normalizeSettingsTab(this.plugin.settings.settingsTab);

		const bar = containerEl.createDiv({ cls: 'yearplan-tabs', attr: { role: 'tablist' } });
		for (const tab of SETTINGS_TABS) {
			const btn = bar.createEl('button', { cls: 'yearplan-tab', text: tab.name, attr: { role: 'tab', 'aria-selected': String(tab.id === current) } });
			btn.toggleClass('is-active', tab.id === current);
			btn.addEventListener('click', () => {
				this.plugin.settings.settingsTab = tab.id;
				void this.plugin.saveSettings();
				this.redraw();
			});
		}

		const page = containerEl.createDiv({ cls: 'yearplan-tab-page', attr: { role: 'tabpanel' } });
		this.displayTab(page, current);
	}

	/** Redraws the page in place (a switch shows or hides settings), keeping the scroll position. */
	private redraw(): void {
		const top = this.containerEl.scrollTop;
		this.display();
		this.containerEl.scrollTop = top;
	}

	private displayTab(el: HTMLElement, tab: SettingsTabId): void {
		if (tab === 'general') this.displayGeneral(el);
		else if (tab === 'views') this.displayViews(el);
		else if (tab === 'tasks') this.displayTasks(el);
		else if (tab === 'journal') this.displayJournal(el);
		else if (tab === 'ai') displayAiSettings(el, this.plugin, () => this.redraw());
		else displayReminderSettings(el, this.plugin, () => this.redraw());
	}

	private on(id: FeatureId): boolean {
		return isEnabled(this.plugin.settings, id);
	}

	private switch(el: HTMLElement, id: FeatureId, desc: string, name?: string): Setting {
		return featureSwitch(el, this.plugin, id, desc, () => this.redraw(), name);
	}

	private displayGeneral(el: HTMLElement): void {
		new Setting(el)
			.setName('Focus year')
			.setDesc('The year the planner centres on. Leave empty for the current year.')
			.addText(text => text
				.setPlaceholder(String(new Date().getFullYear()))
				.setValue(this.plugin.settings.focusYear > 0 ? String(this.plugin.settings.focusYear) : '')
				.onChange(async value => {
					const year = Number.parseInt(value, 10);
					this.plugin.settings.focusYear = Number.isFinite(year) && year > 1900 ? year : 0;
					await this.plugin.saveSettings();
				}));
		this.switch(el, 'view', 'Show the planner view, its commands and its sidebar.');
		if (this.on('view')) {
			this.switch(el, 'view.ribbon', 'Add an icon to the left ribbon.');
			this.switch(el, 'view.quickCapture', 'Add a task from the planner or with a command.');
			if (this.on('view.quickCapture')) this.switch(el, 'view.quickCapture.naturalDates', 'Pick dates out of what you type, like "tomorrow" or "due friday".');
		}
		this.switch(el, 'taskDetails', 'Edit a task in a window.');
		this.switch(el, 'postpone', 'Move a task to later: +1 day, +1 week or next Monday, from the task window and the task menu.');
		this.switch(el, 'subtasks', 'Show how many subtasks of a task are done, like 2/5.');
		this.switch(el, 'dependencies', 'Mark a task as blocked by another task and show what blocks it.');
		this.switch(el, 'timeTracking', 'Clock in and out on a task, with the time spent kept on its line and a status bar timer.');
	}

	private displayViews(el: HTMLElement): void {
		if (!this.on('view')) {
			el.createEl('p', { cls: 'setting-item-description', text: 'The Yearplan view is off. Turn it on in the general tab.' });
			return;
		}
		for (const mode of VIEW_MODES) this.switch(el, `view.${mode}`, `Show the ${MODE_NAMES[mode]} view.`);
		this.switch(el, 'view.periods', 'List periods in the sidebar.');
		this.switch(el, 'view.miniCalendar', 'A month calendar in the sidebar with week numbers and a dot under days that have tasks.');
		this.switch(el, 'view.yearHeatmap', 'In the Year view, a heatmap of the tasks you finished each day.');
		this.switch(el, 'view.customPeriods', 'Your own periods, like two-week sprints, listed in the sidebar with their tasks.');
		if (this.on('view.customPeriods')) this.displayCustomPeriods(el);
	}

	private displayCustomPeriods(el: HTMLElement): void {
		const list = this.plugin.settings.customPeriods;
		const save = async () => {
			await this.plugin.saveSettings();
			this.plugin.refreshViews();
		};
		for (const def of list) {
			new Setting(el)
				.setName(def.name)
				.setDesc(`From ${def.start}, ${def.lengthDays} days${def.repeat ? ', repeating' : ''}`)
				.addExtraButton((b) => b.setIcon('trash').setTooltip('Remove').onClick(async () => {
					list.splice(list.indexOf(def), 1);
					await save();
					this.redraw();
				}));
		}
		const draft = { name: '', start: localDay(new Date()), length: '14', repeat: true };
		const status = { el: null as HTMLElement | null };
		const add = new Setting(el)
			.setName('Add a custom period')
			.setDesc('A name, the first start date (year-month-day) and the length in days. A repeating period starts again when each one ends.')
			.addText((t) => t.setPlaceholder('Sprint').onChange((v) => (draft.name = v)))
			.addText((t) => t.setPlaceholder('2026-01-05').setValue(draft.start).onChange((v) => (draft.start = v.trim())))
			.addText((t) => t.setPlaceholder('Days').setValue(draft.length).onChange((v) => (draft.length = v.trim())))
			.addToggle((t) => t.setValue(draft.repeat).setTooltip('Repeat').onChange((v) => (draft.repeat = v)))
			.addButton((b) => b.setButtonText('Add').setCta().onClick(async () => {
				const next = normalizeCustomPeriods([...list, { name: draft.name, start: draft.start, lengthDays: Number(draft.length), repeat: draft.repeat }]);
				if (next.length !== list.length + 1) {
					status.el?.setText(`Needs a new name, a real date and 1 to ${MAX_PERIOD_LENGTH} days.`);
					status.el?.addClass('mod-warning');
					return;
				}
				list.push(next[next.length - 1]);
				await save();
				this.redraw();
			}));
		status.el = add.descEl.createDiv();
	}

	private displayTasks(el: HTMLElement): void {
		if (!this.on('view')) {
			el.createEl('p', { cls: 'setting-item-description', text: 'The Yearplan view is off. Turn it on in the general tab.' });
			return;
		}
		const opts = this.plugin.settings.taskViews;
		const days = (name: string, desc: string, key: keyof TaskViewOptions) =>
			new Setting(el)
				.setName(name)
				.setDesc(desc)
				.addText((text) =>
					text.setValue(String(opts[key])).onChange(async (value) => {
						const n = Number.parseInt(value, 10);
						if (!Number.isFinite(n) || n < 1 || n > 365) return;
						opts[key] = n;
						await this.plugin.saveSettings();
						this.plugin.refreshViews();
					}),
				);
		this.switch(el, 'tasks', 'Task views in the sidebar: lists of Tasks by date, status, priority and tag.');
		if (!this.on('tasks')) return;
		this.switch(el, 'tasks.today', 'Tasks for today and overdue ones.');
		this.switch(el, 'tasks.upcoming', 'Tasks in the coming days, by day.');
		if (this.on('tasks.upcoming')) days('Upcoming days', 'How many days ahead the Upcoming view looks.', 'upcomingDays');
		this.switch(el, 'tasks.inbox', 'Tasks with no date.');
		this.switch(el, 'tasks.inProgress', 'Tasks you have started.');
		this.switch(el, 'tasks.flagged', 'Tasks with high or highest priority.');
		this.switch(el, 'tasks.tags', 'Open Tasks grouped by tag.');
		this.switch(el, 'tasks.review', 'Overdue, stalled and long undated Tasks.');
		if (this.on('tasks.review')) days('Review stall days', 'Days after which a start date or an undated Task counts as stalled.', 'stallDays');
		this.switch(el, 'tasks.completed', 'Tasks finished in the last 30 days.');
		this.switch(el, 'tasks.table', 'Every Task in a sortable, filterable table.');
		this.switch(el, 'tasks.board', 'Tasks as cards in columns by status or priority; drag a card to change it.');
		this.switch(el, 'tasks.roadmap', 'Open Tasks as bars on a timeline from start to due date; drag a bar to change the dates.');
		this.switch(el, 'tasks.habits', 'Recurring Tasks as habits, with streaks and a heatmap of the last 26 weeks.');
		this.switch(el, 'tasks.events', 'Events from calendar links (.ics), listed by day. Read only when the view opens or you press Refresh.');
		if (this.on('tasks.events')) this.displayEvents(el, days);
		this.switch(el, 'tasks.pinned', 'A Pinned section in the sidebar with the tasks you pinned, and Pin in the task window and menu.');
		this.switch(el, 'tasks.savedFilters', 'Your own named queries in the sidebar, each with its task count.');
		if (this.on('tasks.savedFilters')) this.displaySavedFilters(el);
		this.switch(el, 'queryBlocks', 'A code block marked yearplan in any note shows a live list of tasks from a query.');
	}

	private displaySavedFilters(el: HTMLElement): void {
		const list = this.plugin.settings.savedFilters;
		const view = this.plugin.settings.view;
		const save = async () => {
			await this.plugin.saveSettings();
			this.plugin.refreshViews();
		};
		const taken = (name: string, except?: SavedFilter) => list.some((f) => f !== except && f.name.toLowerCase() === name.toLowerCase());
		for (const f of list) {
			const box = el.createDiv({ cls: 'yearplan-filter-edit' });
			new Setting(box)
				.addText((t) => t.setPlaceholder('Name').setValue(f.name).onChange(async (v) => {
					const name = v.trim();
					if (!name || taken(name, f)) return;
					if (view.savedFilter === f.name) view.savedFilter = name;
					f.name = name;
					await save();
				}))
				.addExtraButton((b) => b.setIcon('trash').setTooltip('Remove').onClick(async () => {
					list.splice(list.indexOf(f), 1);
					await save();
					this.redraw();
				}));
			const errors = box.createDiv({ cls: 'yearplan-filter-errors mod-warning' });
			const showErrors = (text: string) => errors.setText(parseQuery(text).errors.join('\n'));
			new Setting(box)
				.setClass('yearplan-filter-query')
				.addTextArea((t) => {
					t.setPlaceholder('not done\ndue before tomorrow\nsort by due').setValue(f.query).onChange(async (v) => {
						f.query = v;
						showErrors(v);
						await save();
					});
					t.inputEl.rows = 4;
				});
			showErrors(f.query);
		}
		const draft = { name: '' };
		new Setting(el)
			.setName('Add a saved filter')
			.setDesc('A name; write its query after adding. Same language as a yearplan code block.')
			.addText((t) => t.setPlaceholder('Name').onChange((v) => (draft.name = v)))
			.addButton((b) => b.setButtonText('Add').setCta().onClick(async () => {
				const name = draft.name.trim();
				if (!name || taken(name)) {
					new Notice('Needs a new, non-empty name.');
					return;
				}
				list.push({ name, query: 'not done' });
				await save();
				this.redraw();
			}));
	}

	private displayEvents(el: HTMLElement, days: (name: string, desc: string, key: keyof TaskViewOptions) => Setting): void {
		days('Event days ahead', 'How many days ahead the Events view looks.', 'eventsDays');
		const hub = this.plugin.events;
		const today = (): string => localDay(new Date());
		const list = el.createDiv();
		const draw = () => {
			list.empty();
			for (const link of hub.links) {
				new Setting(list)
					.setName(link.name)
					.setDesc('Calendar link (kept on this device only)')
					.addExtraButton((b) => b.setIcon('trash').setTooltip('Remove').onClick(() => {
						hub.remove(link.id);
						this.plugin.reloadEvents();
						draw();
					}));
			}
		};
		draw();
		let name = '';
		let url = '';
		let status: HTMLElement | null = null;
		const say = (text: string, error = false) => {
			status?.setText(text);
			status?.toggleClass('mod-warning', error);
		};
		const add = new Setting(el)
			.setName('Add a calendar link')
			.setDesc('A name and the secret .ics address of a calendar (https:// or webcal://). Anyone with the address can read the calendar; it is not synced.')
			.addText((t) => t.setPlaceholder('Name').onChange((v) => (name = v)))
			.addText((t) => t.setPlaceholder('https://…/basic.ics').onChange((v) => (url = v)))
			.addButton((b) => b.setButtonText('Test').onClick(async () => {
				say('Testing…');
				try {
					const n = await hub.test(url, today(), this.plugin.settings.taskViews.eventsDays);
					say(n === 1 ? 'Works: 1 event in the coming days.' : `Works: ${n} events in the coming days.`);
				} catch (e) {
					say(e instanceof Error ? e.message : 'The calendar could not be read.', true);
				}
			}))
			.addButton((b) => b.setButtonText('Add').setCta().onClick(() => {
				try {
					hub.add(name, url);
				} catch (e) {
					say(e instanceof Error ? e.message : 'The link could not be added.', true);
					return;
				}
				this.plugin.reloadEvents();
				this.redraw();
			}));
		status = add.descEl.createDiv({ cls: 'yearplan-events-status' });
	}

	private displayJournal(el: HTMLElement): void {
		this.switch(el, 'journal', 'Periodic notes: Daily, Weekly, Monthly, Quarterly and Yearly.');
		if (!this.on('journal')) return;
		const { settings } = this.plugin;
		const journal = settings.journal;
		const host = this.app as unknown as {
			plugins?: { getPlugin?: (id: string) => { settings?: unknown } | null };
			internalPlugins?: { getPluginById?: (id: string) => { instance?: { options?: unknown } } | undefined };
		};
		const pn = host.plugins?.getPlugin?.('periodic-notes')?.settings;
		const core = host.internalPlugins?.getPluginById?.('daily-notes')?.instance?.options;

		this.switch(el, 'journal.ribbon', "Add an icon that opens today's Daily note.");

		for (const period of PERIODS) {
			const own = journal.periods[period];
			const inherited = inheritedFor(period, pn, core);
			const resolved = period === 'year' ? true : (own.enabled ?? inherited.enabled ?? true);
			new Setting(el)
				.setName(`${PERIOD_NAMES[period]} note`)
				.setDesc(PERIOD_DESC[period])
				.addToggle((t) =>
					t.setValue(this.on(`journal.${period}`) && resolved).onChange(async (v) => {
						settings.features[`journal.${period}`] = v;
						// Switching on overrides a period that Periodic notes has turned off.
						if (v && period !== 'year') own.enabled = inherited.enabled === false ? true : null;
						await this.plugin.saveSettings();
						this.plugin.applyFeatures();
						this.redraw();
					}),
				);
		}

		this.switch(el, 'journal.carryOver', 'Bring earlier unfinished tasks into the Daily note.');
		if (this.on('journal.carryOver')) {
			const copyOn = this.on('journal.carryOver.copy') && journal.carryOver === 'copy';
			new Setting(el)
				.setName('Copy into the new note')
				.setDesc('Off: show them in a list without copying.')
				.addToggle((t) =>
					t.setValue(copyOn).onChange(async (v) => {
						if (v) settings.features['journal.carryOver.copy'] = true;
						journal.carryOver = v ? 'copy' : 'show';
						await this.plugin.saveSettings();
						this.plugin.applyFeatures();
					}),
				);
			new Setting(el)
				.setName('Lookback')
				.setDesc('Days back to look for unfinished tasks in earlier notes.')
				.addText(text => text
					.setValue(String(journal.lookbackDays))
					.onChange(async value => {
						const n = Number.parseInt(value, 10);
						if (!Number.isFinite(n) || n < 0) return;
						journal.lookbackDays = n;
						await this.plugin.saveSettings();
					}));
		}

		this.switch(el, 'journal.templater', 'Run Templater on new notes.');

		const advanced = el.createEl('details', { cls: 'yearplan-settings-section' });
		advanced.open = this.advancedOpen;
		advanced.addEventListener('toggle', () => (this.advancedOpen = advanced.open));
		advanced.createEl('summary', { text: 'Advanced' });
		advanced.createEl('p', { cls: 'setting-item-description', text: 'Leave a field empty to use your Daily notes or Periodic notes settings.' });
		for (const period of PERIODS) {
			if (!this.on(`journal.${period}`)) continue;
			const own = journal.periods[period];
			const inherited = inheritedFor(period, pn, core);
			new Setting(advanced).setName(`${PERIOD_NAMES[period]} note`).setHeading();
			const text = (name: string, key: 'folder' | 'format' | 'template', placeholder: string) =>
				new Setting(advanced).setName(name).addText(t => t
					.setPlaceholder(placeholder)
					.setValue(own[key])
					.onChange(async value => {
						own[key] = value.trim();
						await this.plugin.saveSettings();
					}));
			text('Folder', 'folder', inherited.folder ?? '');
			text('Format', 'format', inherited.format ?? DEFAULT_FORMATS[period]);
			text('Template', 'template', inherited.template ?? '');
		}
	}
}

