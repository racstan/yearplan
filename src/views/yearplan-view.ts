// Thin Obsidian adapter: the yearplan view (one ItemView) with a collapsible rail (quick capture, Periods,
// Journal) and Year, Quarter, Month, Week and Day modes. Reads Tasks from `plugin.index`; edits go back to the Markdown.
import { ItemView, setIcon, type WorkspaceLeaf } from 'obsidian';
import { m as moment } from '../journal/moment';
import type { Journal } from '../journal/journal';
import { PERIOD_NAMES, PERIODS } from '../journal/period';
import type { TaskIndex } from '../index/task-index';
import { isOpen } from '../tasks/task';
import type { EventsHub } from '../events/calendar-links';
import type { EventsEnv } from '../events/render-events';
import { eventsOnDay } from '../events/events-model';
import { renderTaskGroups, renderTaskView } from '../task-views/render-task-view';
import { countTasks, parseQuery, runQuery } from '../query/query';
import type { SavedFilter } from '../query/saved-filters';
import { openTask } from './task-details';
import { SaveFilterModal } from './save-filter-modal';
import { taskViewCount, taskViewDef, TASK_VIEWS, type TaskViewId, type TaskViewOptions } from '../task-views/task-views';
import { isFeatureOn, type FeatureId, type Features } from '../features';
import { effectiveMode, enabledModes, ISO, MODE_NAMES, periodRange, periodTitle, stepPeriod, tasksByDay, VIEW_MODES, weekDays, type ViewMode } from './calendar';
import { currentPeriod, instanceAt, stepPeriod as stepCustomPeriod, tasksInPeriod, type CustomPeriodDef, type PeriodInstance } from './custom-periods';
import { renderCustomPeriod, periodRangeLabel } from './render-custom-period';
import { renderMiniCalendar } from './render-mini-calendar';
import { QuickCaptureModal } from './quick-capture';
import { renderMonth } from './render-month';
import { renderQuarter } from './render-quarter';
import { renderYear } from './render-year';
import { renderTimeline } from './day-timeline';
import { TaskActions } from './task-actions';
import type { ViewContext } from './view-context';
import type { ViewState } from './view-state';

export const VIEW_TYPE_YEARPLAN = 'yearplan-view';

export interface ViewHost {
	settings: { view: ViewState; features: Features; taskViews: TaskViewOptions; customPeriods: CustomPeriodDef[]; savedFilters: SavedFilter[] };
	saveSettings(): Promise<void>;
	index: TaskIndex;
	journal: Journal;
	/** 'HH:mm' for date-only Reminders, from the reminder settings. */
	reminderTime?: () => string;
	/** Whether the reminders feature is on. */
	remindersOn?: () => boolean;
	/** Opens Yearplan's settings tab. */
	openSettings?: () => void;
	/** Calendar links and events for the Events view. */
	events?: EventsHub;
	/** Whether Plan with AI is on and a Backend is installed. */
	aiAvailable?: () => boolean;
	/** Opens the Plan with AI window. */
	planWithAi?: () => void;
}

const MODE_ICONS: Record<ViewMode, string> = {
	year: 'calendar-range',
	quarter: 'layout-grid',
	month: 'calendar-days',
	week: 'calendar-fold',
	day: 'calendar-clock',
};

export class YearplanView extends ItemView {
	private readonly actions: TaskActions;
	private stop: (() => void) | null = null;
	private timer: number | null = null;
	private saveTimer: number | null = null;
	private renderedMode: ViewMode | null = null;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly host: ViewHost,
	) {
		super(leaf);
		this.actions = new TaskActions(this.app, host.journal);
	}

	getViewType(): string {
		return VIEW_TYPE_YEARPLAN;
	}

	getDisplayText(): string {
		return 'Yearplan';
	}

	getIcon(): string {
		return 'calendar-range';
	}

	private get state(): ViewState {
		return this.host.settings.view;
	}

	private on(id: FeatureId): boolean {
		return isFeatureOn(this.host.settings.features, id);
	}

	/** The mode shown: the saved one, or the next enabled one when it is off; null when every mode is off. */
	private get mode(): ViewMode | null {
		return effectiveMode(this.state.mode, enabledModes(this.host.settings.features));
	}

	/** The task view shown: the saved one while it and the task views are on, else null (the period mode shows). */
	private get taskView(): TaskViewId | null {
		const id = this.state.taskView;
		return id && this.on('tasks') && this.on(taskViewDef(id).featureId) ? id : null;
	}

	/** The custom period shown: the saved one while the switch is on and its definition still exists, else null. */
	private get customPeriod(): { def: CustomPeriodDef; inst: PeriodInstance } | null {
		const sel = this.state.customPeriod;
		if (!sel || !this.on('view.customPeriods')) return null;
		const def = this.host.settings.customPeriods.find((d) => d.name === sel.name);
		const inst = def ? instanceAt(def, sel.index) : null;
		return def && inst ? { def, inst } : null;
	}

	private openCustomPeriod(name: string, index: number): void {
		if (!this.on('view.customPeriods')) return;
		this.update({ customPeriod: { name, index }, taskView: null, savedFilter: null });
	}

	/** The Saved filter shown: the saved one while the switches are on and it still exists, else null. */
	private get savedFilter(): SavedFilter | null {
		const name = this.state.savedFilter;
		if (!name || !this.on('tasks') || !this.on('tasks.savedFilters')) return null;
		return this.host.settings.savedFilters.find((f) => f.name === name) ?? null;
	}

	private saveFilter(query: string): void {
		const list = this.host.settings.savedFilters;
		new SaveFilterModal(this.app, list, query, (f) => {
			list.push(f);
			void this.host.saveSettings();
			this.openSavedFilter(f.name);
		}).open();
	}

	private openSavedFilter(name: string): void {
		if (!this.on('tasks') || !this.on('tasks.savedFilters')) return;
		this.update({ savedFilter: name, taskView: null, customPeriod: null });
	}

	/** Shows task view `id` in the main area (nothing happens when it is off). */
	openTaskView(id: TaskViewId): void {
		if (!this.on('tasks') || !this.on(taskViewDef(id).featureId)) return;
		this.update({ taskView: id, customPeriod: null, savedFilter: null });
		if (id === 'events') this.loadEvents(false);
	}

	/** Whether the Events view is on and a calendar is linked: the only case that may touch the network. */
	private get eventsHub(): EventsHub | null {
		const hub = this.host.events;
		return hub && this.on('tasks') && this.on('tasks.events') && hub.links.length > 0 ? hub : null;
	}

	/** Reads the calendars (those without fresh events, or all when `force`) and redraws. No timer: only on open and Refresh. */
	loadEvents(force: boolean): void {
		const hub = this.eventsHub;
		if (!hub) {
			this.render();
			return;
		}
		const days = this.host.settings.taskViews.eventsDays;
		const pending = hub.load(moment().format(ISO), days, force);
		this.render();
		void pending.then(() => {
			if (this.contentEl.isConnected) this.render();
		});
	}

	private eventsEnv(hub: EventsHub): EventsEnv {
		return {
			hub,
			days: this.host.settings.taskViews.eventsDays,
			refresh: () => this.loadEvents(true),
			openSettings: this.host.openSettings,
		};
	}

	/** Open count of a task view: Tasks, or for Events the events today (from what is already read). */
	private countOf(id: TaskViewId, ctx: ViewContext): number {
		if (id === 'events') {
			const hub = this.eventsHub;
			return hub ? eventsOnDay(hub.snapshot().events, ctx.today) : 0;
		}
		return taskViewCount(id, ctx.tasks, ctx.today, this.host.settings.taskViews);
	}

	private get date(): string {
		return this.state.date || moment().format(ISO);
	}

	async onOpen(): Promise<void> {
		this.contentEl.addClass('yearplan-view');
		this.contentEl.setAttr('tabindex', '0');
		this.registerDomEvent(this.contentEl, 'keydown', (e) => this.onKey(e));
		this.stop = this.host.index.onChange(() => this.scheduleRender());
		this.render();
		this.loadEvents(false);
	}

	async onClose(): Promise<void> {
		this.stop?.();
		if (this.timer !== null) window.clearTimeout(this.timer);
		if (this.saveTimer !== null) {
			window.clearTimeout(this.saveTimer);
			await this.host.saveSettings();
		}
	}

	/** Opens quick capture for `date` (default: the date shown, or today in Year and Quarter modes). */
	capture(date?: string, text = ''): void {
		if (!this.on('view.quickCapture')) return;
		const mode = this.mode;
		const day = date ?? (mode === 'day' || mode === 'week' ? this.date : moment().format(ISO));
		new QuickCaptureModal(this.app, this.actions, day, text, this.on('view.quickCapture.naturalDates')).open();
	}

	private scheduleRender(): void {
		if (this.timer !== null) window.clearTimeout(this.timer);
		this.timer = window.setTimeout(() => {
			this.timer = null;
			this.render();
		}, 150);
	}

	private update(patch: Partial<ViewState>, rerender = true): void {
		Object.assign(this.state, patch);
		if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
		this.saveTimer = window.setTimeout(() => {
			this.saveTimer = null;
			void this.host.saveSettings();
		}, 500);
		if (rerender) this.render();
	}

	/** Goes to `requested`, or to the next enabled mode when it is off. */
	private goTo(requested: ViewMode, date: string): void {
		const mode = effectiveMode(requested, enabledModes(this.host.settings.features));
		if (!mode) return;
		this.update({ mode, taskView: null, customPeriod: null, savedFilter: null, miniMonth: '', date: date === moment().format(ISO) ? '' : date });
	}

	private step(dir: -1 | 1): void {
		const mode = this.mode;
		if (!mode || this.taskView || this.customPeriod || this.savedFilter) return;
		this.goTo(mode, stepPeriod(moment(this.date, ISO), mode, dir).format(ISO));
	}

	private context(): ViewContext {
		const tasks = this.host.index.store.all();
		return {
			m: moment,
			today: moment().format(ISO),
			date: this.date,
			tasks,
			actions: this.actions,
			app: this.app,
			reminderTime: this.host.reminderTime?.() ?? '09:00',
			reminders: this.host.remindersOn?.() ?? false,
			quickCapture: this.on('view.quickCapture'),
			taskDetails: this.on('taskDetails'),
			naturalDates: this.on('view.quickCapture.naturalDates'),
			postpone: this.on('postpone'),
			subtasks: this.on('subtasks'),
			dependencies: this.on('dependencies'),
			timeTracking: this.on('timeTracking'),
			pinned: this.on('tasks.pinned'),
			saveFilter: this.on('tasks.savedFilters') ? (query) => this.saveFilter(query) : undefined,
			goTo: (mode, date) => this.goTo(mode, date),
			capture: (date, text) => this.capture(date, text),
			view: this.state,
			patchView: (patch, rerender = true) => this.update(patch, rerender),
			yearHeatmap: this.on('view.yearHeatmap'),
			isFolded: (key) => this.state.folded[key] === true,
			setFolded: (key, folded) => {
				if (folded) this.state.folded[key] = true;
				else delete this.state.folded[key];
				this.update({}, false);
			},
		};
	}

	render(): void {
		const scrollTop = this.contentEl.querySelector('.yearplan-body')?.scrollTop ?? 0;
		const timeline = this.contentEl.querySelector('.yearplan-timeline-scroll');
		const taskView = this.taskView;
		const custom = taskView ? null : this.customPeriod;
		const saved = taskView || custom ? null : this.savedFilter;
		const mode = taskView || custom || saved ? null : this.mode;
		const timelineTop = timeline && this.renderedMode === mode ? timeline.scrollTop : null;
		this.renderedMode = mode;
		const root = this.contentEl;
		root.empty();
		const ctx = this.context();
		const shell = root.createDiv({ cls: 'yearplan-shell' });
		shell.toggleClass('is-rail-collapsed', this.state.railCollapsed);
		this.renderRail(shell.createDiv({ cls: 'yearplan-rail' }), ctx, mode, taskView, custom, saved);
		const main = shell.createDiv({ cls: 'yearplan-main' });
		if (taskView) {
			const count = this.countOf(taskView, ctx);
			this.renderTaskViewBar(main.createDiv({ cls: 'yearplan-topbar' }), taskView, count);
			const tvBody = main.createDiv({ cls: 'yearplan-body yearplan-mode-taskview' });
			const hub = this.host.events;
			renderTaskView(tvBody, ctx, taskView, this.host.settings.taskViews, taskView === 'events' && hub ? this.eventsEnv(hub) : undefined);
			tvBody.scrollTop = scrollTop;
			return;
		}
		if (custom) {
			this.renderCustomPeriodBar(main.createDiv({ cls: 'yearplan-topbar' }), ctx, custom.def, custom.inst);
			const cpBody = main.createDiv({ cls: 'yearplan-body yearplan-mode-taskview' });
			renderCustomPeriod(cpBody, ctx, custom.inst);
			cpBody.scrollTop = scrollTop;
			return;
		}
		if (saved) {
			const query = parseQuery(saved.query);
			const groups = runQuery(query, ctx.tasks, ctx.today, ctx.m);
			this.renderSavedFilterBar(main.createDiv({ cls: 'yearplan-topbar' }), saved.name, countTasks(groups));
			const sfBody = main.createDiv({ cls: 'yearplan-body yearplan-mode-taskview' });
			if (query.errors.length > 0) sfBody.createDiv({ cls: 'yearplan-query-errors', text: query.errors.join('\n') });
			renderTaskGroups(sfBody, ctx, `sf:${saved.name}`, groups, 'filter', 'No task matches this filter');
			sfBody.scrollTop = scrollTop;
			return;
		}
		if (!mode) {
			const empty = main.createDiv({ cls: 'yearplan-empty' });
			setIcon(empty.createDiv({ cls: 'yearplan-empty-icon' }), 'calendar-off');
			empty.createDiv({ text: 'All view modes are off' });
			empty.createDiv({ cls: 'yearplan-muted', text: 'Turn one on under Features in the Yearplan settings.' });
			return;
		}
		this.renderTopBar(main.createDiv({ cls: 'yearplan-topbar' }), mode);
		const body = main.createDiv({ cls: `yearplan-body yearplan-mode-${mode}` });
		switch (mode) {
			case 'year':
				renderYear(body, ctx);
				break;
			case 'quarter':
				renderQuarter(body, ctx);
				break;
			case 'month':
				renderMonth(body, ctx);
				break;
			case 'week':
				renderTimeline(body, ctx, weekDays(moment(this.date, ISO)));
				break;
			case 'day':
				renderTimeline(body, ctx, [this.date]);
				break;
		}
		body.scrollTop = scrollTop;
		if (timelineTop !== null) {
			window.requestAnimationFrame(() => {
				const el = body.querySelector('.yearplan-timeline-scroll');
				if (el) el.scrollTop = timelineTop;
			});
		}
	}

	private section(parent: HTMLElement, key: string, label: string, fill: (el: HTMLElement) => void): void {
		const folded = this.state.folded[key] === true;
		const sec = parent.createDiv({ cls: 'yearplan-rail-section' });
		const head = sec.createDiv({ cls: 'yearplan-rail-section-head', attr: { role: 'button', tabindex: '0', 'aria-expanded': String(!folded) } });
		head.createSpan({ cls: 'yearplan-section-label', text: label });
		setIcon(head.createSpan({ cls: 'yearplan-caret' }), folded ? 'chevron-right' : 'chevron-down');
		const toggle = () => {
			if (folded) delete this.state.folded[key];
			else this.state.folded[key] = true;
			this.update({});
		};
		head.addEventListener('click', toggle);
		head.addEventListener('keydown', (e) => {
			if (e.key === 'Enter' || e.key === ' ') {
				e.preventDefault();
				toggle();
			}
		});
		if (!folded) fill(sec.createDiv({ cls: 'yearplan-rail-section-body' }));
	}

	private renderRail(rail: HTMLElement, ctx: ViewContext, current: ViewMode | null, taskView: TaskViewId | null, custom: { def: CustomPeriodDef; inst: PeriodInstance } | null, saved: SavedFilter | null): void {
		const brand = rail.createDiv({ cls: 'yearplan-brand' });
		setIcon(brand.createSpan({ cls: 'yearplan-brand-icon' }), 'calendar-range');
		brand.createSpan({ cls: 'yearplan-brand-name', text: 'Yearplan' });
		if (this.host.openSettings) {
			const openSettings = () => this.host.openSettings?.();
			const gear = brand.createDiv({ cls: 'clickable-icon yearplan-icon-button yearplan-settings-button', attr: { 'aria-label': 'Yearplan settings', role: 'button', tabindex: '0' } });
			setIcon(gear, 'settings');
			gear.addEventListener('click', () => openSettings());
			gear.addEventListener('keydown', (e) => {
				if (e.key === 'Enter' || e.key === ' ') {
					e.preventDefault();
					openSettings();
				}
			});
		}
		if (this.on('view.quickCapture')) {
			const add = rail.createEl('button', { cls: 'mod-cta yearplan-new-task' });
			add.createSpan({ text: 'New task' });
			setIcon(add.createSpan({ cls: 'yearplan-new-task-icon' }), 'plus');
			add.addEventListener('click', () => this.capture());
		}
		if (this.host.aiAvailable?.() && this.host.planWithAi) {
			const plan = this.host.planWithAi;
			const ai = rail.createEl('button', { cls: 'yearplan-new-task yearplan-plan-ai' });
			ai.createSpan({ text: 'Plan with AI' });
			setIcon(ai.createSpan({ cls: 'yearplan-new-task-icon' }), 'sparkles');
			ai.addEventListener('click', () => plan());
		}

		if (this.on('view.periods')) this.renderPeriods(rail, ctx, current);
		if (this.on('view.miniCalendar')) this.section(rail, 'section:miniCalendar', 'Calendar', (el) => renderMiniCalendar(el, ctx));
		if (this.on('view.customPeriods')) this.renderCustomPeriods(rail, ctx, custom);
		if (this.on('tasks') && this.on('tasks.pinned')) this.renderPinned(rail, ctx);
		if (this.on('tasks')) this.renderTaskViews(rail, ctx, taskView);
		if (this.on('tasks') && this.on('tasks.savedFilters')) this.renderSavedFilters(rail, ctx, saved);
		if (this.on('journal')) this.renderJournal(rail);
	}

	/** Journal section: one row per Periodic note that is on, for the period around the selected date. */
	private renderJournal(rail: HTMLElement): void {
		const periods = PERIODS.filter((p) => this.on(`journal.${p}`));
		if (periods.length === 0) return;
		this.section(rail, 'section:journal', 'Journal', (el) => {
			const date = moment(this.date, ISO);
			for (const period of periods) {
				const row = el.createDiv({ cls: 'yearplan-nav-row', attr: { role: 'button', tabindex: '0' } });
				const exists = this.app.vault.getAbstractFileByPath(this.host.journal.pathFor(period, date)) !== null;
				row.toggleClass('is-missing', !exists);
				setIcon(row.createSpan({ cls: 'yearplan-nav-icon' }), 'notebook-pen');
				row.createSpan({ cls: 'yearplan-nav-label', text: `${PERIOD_NAMES[period]} note` });
				row.createSpan({ cls: 'yearplan-nav-hint', text: periodTitle(date, period) });
				row.setAttr('aria-label', exists ? `Open the ${PERIOD_NAMES[period]} note` : `Create the ${PERIOD_NAMES[period]} note`);
				const open = () => void this.host.journal.openPeriodicNote(period, date, { newLeaf: true });
				row.addEventListener('click', open);
				row.addEventListener('keydown', (e) => {
					if (e.key === 'Enter' || e.key === ' ') {
						e.preventDefault();
						open();
					}
				});
			}
		});
	}

	/** Pinned section: the open pinned Tasks (hidden when there are none); a click opens the Task. */
	private renderPinned(rail: HTMLElement, ctx: ViewContext): void {
		const pinned = ctx.tasks.filter((t) => t.pinned && isOpen(t));
		if (pinned.length === 0) return;
		this.section(rail, 'section:pinned', 'Pinned', (el) => {
			for (const t of pinned) {
				const row = el.createDiv({ cls: 'yearplan-nav-row yearplan-pinned-row', attr: { role: 'button', tabindex: '0' } });
				setIcon(row.createSpan({ cls: 'yearplan-nav-icon' }), 'pin');
				row.createSpan({ cls: 'yearplan-nav-label', text: t.description });
				if (t.dueDate) row.createSpan({ cls: `yearplan-chip yearplan-chip-${t.dueDate < ctx.today ? 'overdue' : 'due'}`, text: ctx.m(t.dueDate, ISO).format('D MMM') });
				row.addEventListener('click', (e) => openTask(t, ctx, e));
				row.addEventListener('keydown', (e) => {
					if (e.key === 'Enter' || e.key === ' ') {
						e.preventDefault();
						openTask(t, ctx);
					}
				});
			}
		});
	}

	/** Saved filters section: one row per filter with its count. */
	private renderSavedFilters(rail: HTMLElement, ctx: ViewContext, selected: SavedFilter | null): void {
		const filters = this.host.settings.savedFilters;
		if (filters.length === 0) return;
		this.section(rail, 'section:savedFilters', 'Saved filters', (el) => {
			for (const f of filters) {
				const row = el.createDiv({ cls: 'yearplan-nav-row', attr: { role: 'button', tabindex: '0' } });
				row.toggleClass('is-active', selected?.name === f.name);
				setIcon(row.createSpan({ cls: 'yearplan-nav-icon' }), 'filter');
				row.createSpan({ cls: 'yearplan-nav-label', text: f.name });
				const n = countTasks(runQuery(parseQuery(f.query), ctx.tasks, ctx.today, ctx.m));
				if (n > 0) row.createSpan({ cls: 'yearplan-count', text: String(n) });
				const open = () => this.openSavedFilter(f.name);
				row.addEventListener('click', open);
				row.addEventListener('keydown', (e) => {
					if (e.key === 'Enter' || e.key === ' ') {
						e.preventDefault();
						open();
					}
				});
			}
		});
	}

	private renderSavedFilterBar(bar: HTMLElement, name: string, count: number): void {
		const toggle = bar.createDiv({
			cls: 'clickable-icon yearplan-icon-button',
			attr: { 'aria-label': this.state.railCollapsed ? 'Show sidebar' : 'Hide sidebar', role: 'button', tabindex: '0' },
		});
		setIcon(toggle, this.state.railCollapsed ? 'panel-left-open' : 'panel-left-close');
		toggle.addEventListener('click', () => this.update({ railCollapsed: !this.state.railCollapsed }));
		bar.createDiv({ cls: 'yearplan-period-title', text: name });
		bar.createSpan({ cls: 'yearplan-count yearplan-tv-total', text: String(count) });
	}

	/** Tasks section: one row per task view that is on, with its open count. */
	private renderTaskViews(rail: HTMLElement, ctx: ViewContext, current: TaskViewId | null): void {
		const views = TASK_VIEWS.filter((v) => this.on(v.featureId));
		if (views.length === 0) return;
		this.section(rail, 'section:tasks', 'Tasks', (el) => {
			for (const v of views) {
				const row = el.createDiv({ cls: 'yearplan-nav-row', attr: { role: 'button', tabindex: '0' } });
				row.toggleClass('is-active', v.id === current);
				setIcon(row.createSpan({ cls: 'yearplan-nav-icon' }), v.icon);
				row.createSpan({ cls: 'yearplan-nav-label', text: v.name });
				const n = this.countOf(v.id, ctx);
				if (n > 0) row.createSpan({ cls: 'yearplan-count', text: String(n) });
				const open = () => this.openTaskView(v.id);
				row.addEventListener('click', open);
				row.addEventListener('keydown', (e) => {
					if (e.key === 'Enter' || e.key === ' ') {
						e.preventDefault();
						open();
					}
				});
			}
		});
	}

	/** Custom periods section: one row per definition for its current instance (name, number, dates) with its open Task count. */
	private renderCustomPeriods(rail: HTMLElement, ctx: ViewContext, selected: { def: CustomPeriodDef; inst: PeriodInstance } | null): void {
		const defs = this.host.settings.customPeriods;
		if (defs.length === 0) return;
		this.section(rail, 'section:customPeriods', 'Custom periods', (el) => {
			for (const def of defs) {
				const inst = currentPeriod(def, ctx.today);
				const row = el.createDiv({ cls: 'yearplan-nav-row', attr: { role: 'button', tabindex: '0' } });
				row.toggleClass('is-active', selected?.def.name === def.name);
				setIcon(row.createSpan({ cls: 'yearplan-nav-icon' }), 'repeat-2');
				if (!inst) {
					row.addClass('is-missing');
					row.createSpan({ cls: 'yearplan-nav-label', text: def.name });
					row.createSpan({ cls: 'yearplan-nav-hint', text: ctx.today < def.start ? 'not started' : 'ended' });
					continue;
				}
				row.createSpan({ cls: 'yearplan-nav-label', text: `${def.name} ${inst.index}` });
				row.createSpan({ cls: 'yearplan-nav-hint', text: periodRangeLabel(ctx, inst) });
				const n = tasksInPeriod(ctx.tasks, inst, true).length;
				if (n > 0) row.createSpan({ cls: 'yearplan-count', text: String(n) });
				const open = () => this.openCustomPeriod(def.name, inst.index);
				row.addEventListener('click', open);
				row.addEventListener('keydown', (e) => {
					if (e.key === 'Enter' || e.key === ' ') {
						e.preventDefault();
						open();
					}
				});
			}
		});
	}

	private renderCustomPeriodBar(bar: HTMLElement, ctx: ViewContext, def: CustomPeriodDef, inst: PeriodInstance): void {
		const icon = (parent: HTMLElement, name: string, label: string, onClick: () => void) => {
			const b = parent.createDiv({ cls: 'clickable-icon yearplan-icon-button', attr: { 'aria-label': label, role: 'button', tabindex: '0' } });
			setIcon(b, name);
			b.addEventListener('click', onClick);
			return b;
		};
		icon(bar, this.state.railCollapsed ? 'panel-left-open' : 'panel-left-close', this.state.railCollapsed ? 'Show sidebar' : 'Hide sidebar', () =>
			this.update({ railCollapsed: !this.state.railCollapsed }),
		);
		const nav = bar.createDiv({ cls: 'yearplan-nav' });
		const go = (dir: -1 | 1) => {
			const to = stepCustomPeriod(def, inst, dir);
			if (to) this.openCustomPeriod(def.name, to.index);
		};
		const prev = icon(nav, 'chevron-left', 'Previous', () => go(-1));
		prev.toggleClass('is-disabled', stepCustomPeriod(def, inst, -1) === null);
		const now = currentPeriod(def, ctx.today);
		const current = nav.createEl('button', { cls: 'yearplan-today', text: 'Current' });
		current.disabled = now === null;
		current.addEventListener('click', () => now && this.openCustomPeriod(def.name, now.index));
		const next = icon(nav, 'chevron-right', 'Next', () => go(1));
		next.toggleClass('is-disabled', stepCustomPeriod(def, inst, 1) === null);
		bar.createDiv({ cls: 'yearplan-period-title', text: `${def.name} ${inst.index} · ${periodRangeLabel(ctx, inst)}` });
		bar.createSpan({ cls: 'yearplan-count yearplan-tv-total', text: String(tasksInPeriod(ctx.tasks, inst, true).length) });
	}

	private renderPeriods(rail: HTMLElement, ctx: ViewContext, current: ViewMode | null): void {
		this.section(rail, 'section:periods', 'Periods', (el) => {
			const date = moment(this.date, ISO);
			for (const mode of enabledModes(this.host.settings.features)) {
				const row = el.createDiv({ cls: 'yearplan-nav-row', attr: { role: 'button', tabindex: '0' } });
				row.toggleClass('is-active', mode === current);
				setIcon(row.createSpan({ cls: 'yearplan-nav-icon' }), MODE_ICONS[mode]);
				row.createSpan({ cls: 'yearplan-nav-label', text: MODE_NAMES[mode] });
				const range = periodRange(date, mode);
				const open = [...tasksByDay(ctx.tasks.filter(isOpen), range).values()].reduce((n, ts) => n + ts.length, 0);
				if (open > 0) row.createSpan({ cls: 'yearplan-count', text: String(open) });
				row.addEventListener('click', () => this.goTo(mode, this.date));
			}
		});
	}

	private renderTaskViewBar(bar: HTMLElement, id: TaskViewId, count: number): void {
		const toggle = bar.createDiv({
			cls: 'clickable-icon yearplan-icon-button',
			attr: { 'aria-label': this.state.railCollapsed ? 'Show sidebar' : 'Hide sidebar', role: 'button', tabindex: '0' },
		});
		setIcon(toggle, this.state.railCollapsed ? 'panel-left-open' : 'panel-left-close');
		toggle.addEventListener('click', () => this.update({ railCollapsed: !this.state.railCollapsed }));
		bar.createDiv({ cls: 'yearplan-period-title', text: taskViewDef(id).name });
		bar.createSpan({ cls: 'yearplan-count yearplan-tv-total', text: String(count) });
	}

	private renderTopBar(bar: HTMLElement, current: ViewMode): void {
		const icon = (parent: HTMLElement, name: string, label: string, onClick: () => void) => {
			const b = parent.createDiv({ cls: 'clickable-icon yearplan-icon-button', attr: { 'aria-label': label, role: 'button', tabindex: '0' } });
			setIcon(b, name);
			b.addEventListener('click', onClick);
			return b;
		};
		icon(bar, this.state.railCollapsed ? 'panel-left-open' : 'panel-left-close', this.state.railCollapsed ? 'Show sidebar' : 'Hide sidebar', () =>
			this.update({ railCollapsed: !this.state.railCollapsed }),
		);
		const nav = bar.createDiv({ cls: 'yearplan-nav' });
		icon(nav, 'chevron-left', 'Previous', () => this.step(-1));
		const today = nav.createEl('button', { cls: 'yearplan-today', text: 'Today' });
		today.addEventListener('click', () => this.goTo(current, moment().format(ISO)));
		icon(nav, 'chevron-right', 'Next', () => this.step(1));
		bar.createDiv({ cls: 'yearplan-period-title', text: periodTitle(moment(this.date, ISO), current) });
		bar.createDiv({ cls: 'yearplan-spacer' });

		const seg = bar.createDiv({ cls: 'yearplan-segmented', attr: { role: 'tablist' } });
		for (const mode of enabledModes(this.host.settings.features)) {
			const b = seg.createEl('button', { cls: 'yearplan-segment', text: MODE_NAMES[mode], attr: { role: 'tab', 'aria-selected': String(mode === current) } });
			b.toggleClass('is-active', mode === current);
			b.addEventListener('click', () => this.goTo(mode, this.date));
		}
		if (this.on('journal') && this.on(`journal.${current}`)) {
			icon(bar, 'notebook-pen', `Open the ${PERIOD_NAMES[current]} note`, () => {
				void this.host.journal.openPeriodicNote(current, moment(this.date, ISO), { newLeaf: true });
			});
		}
	}

	private onKey(e: KeyboardEvent): void {
		const target = e.target as HTMLElement | null;
		if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		const n = Number.parseInt(e.key, 10);
		if (e.key === 'ArrowLeft') this.step(-1);
		else if (e.key === 'ArrowRight') this.step(1);
		else if (e.key === 't' || e.key === 'T') this.goTo(this.mode ?? this.state.mode, moment().format(ISO));
		else if ((e.key === 'n' || e.key === 'N') && this.on('view.quickCapture')) this.capture();
		else if (n >= 1 && n <= 5 && enabledModes(this.host.settings.features).includes(VIEW_MODES[n - 1])) this.goTo(VIEW_MODES[n - 1], this.date);
		else return;
		e.preventDefault();
	}
}

