// Thin Obsidian adapter: the yearplan view (one ItemView) with a collapsible rail (quick capture, Periods, Goals)
// and Year, Quarter, Month, Week and Day modes. Reads Tasks from `plugin.index`; edits go back to the Markdown.
import { ItemView, setIcon, type WorkspaceLeaf } from 'obsidian';
import { m as moment } from '../journal/moment';
import type { Journal } from '../journal/journal';
import { PERIOD_NAMES } from '../journal/period';
import type { TaskIndex } from '../index/task-index';
import { isOpen } from '../tasks/task';
import { ISO, MODE_NAMES, periodRange, periodTitle, stepPeriod, tasksByDay, VIEW_MODES, weekDays, type ViewMode } from './calendar';
import { buildGoalTree, type PeriodOf } from './goal-tree';
import { renderGoalTree } from './goal-tree-view';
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
	settings: { view: ViewState };
	saveSettings(): Promise<void>;
	index: TaskIndex;
	journal: Journal;
	/** 'HH:mm' for date-only Reminders, from the reminder settings. */
	reminderTime?: () => string;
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

	private get date(): string {
		return this.state.date || moment().format(ISO);
	}

	async onOpen(): Promise<void> {
		this.contentEl.addClass('yearplan-view');
		this.contentEl.setAttr('tabindex', '0');
		this.registerDomEvent(this.contentEl, 'keydown', (e) => this.onKey(e));
		this.stop = this.host.index.onChange(() => this.scheduleRender());
		this.render();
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
		const day = date ?? (this.state.mode === 'day' || this.state.mode === 'week' ? this.date : moment().format(ISO));
		const goals = this.goalNames();
		new QuickCaptureModal(this.app, this.actions, day, text, goals).open();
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

	private goTo(mode: ViewMode, date: string): void {
		this.update({ mode, date: date === moment().format(ISO) ? '' : date });
	}

	private step(dir: -1 | 1): void {
		const next = stepPeriod(moment(this.date, ISO), this.state.mode, dir).format(ISO);
		this.goTo(this.state.mode, next);
	}

	private periodOf(): PeriodOf {
		const cache = new Map<string, ReturnType<PeriodOf>>();
		return (path) => {
			if (!cache.has(path)) {
				const hit = this.host.journal.detect(path);
				cache.set(path, hit ? { period: hit.period, year: hit.date.year() } : null);
			}
			return cache.get(path) ?? null;
		};
	}

	private goalNames(): string[] {
		const tasks = this.host.index.store.all();
		const tree = buildGoalTree(tasks, Number(this.date.slice(0, 4)), this.periodOf());
		return [...tree.goals.map((g) => g.task.description), ...tree.goals.flatMap((g) => g.milestones.map((m) => m.task.description)), ...tree.looseMilestones.map((m) => m.task.description)];
	}

	private context(): ViewContext {
		const tasks = this.host.index.store.all();
		return {
			m: moment,
			today: moment().format(ISO),
			date: this.date,
			tasks,
			tree: buildGoalTree(tasks, Number(this.date.slice(0, 4)), this.periodOf()),
			actions: this.actions,
			app: this.app,
			reminderTime: this.host.reminderTime?.() ?? '09:00',
			goTo: (mode, date) => this.goTo(mode, date),
			capture: (date, text) => this.capture(date, text),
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
		const timelineTop = timeline && this.renderedMode === this.state.mode ? timeline.scrollTop : null;
		this.renderedMode = this.state.mode;
		const root = this.contentEl;
		root.empty();
		const ctx = this.context();
		const shell = root.createDiv({ cls: 'yearplan-shell' });
		shell.toggleClass('is-rail-collapsed', this.state.railCollapsed);
		this.renderRail(shell.createDiv({ cls: 'yearplan-rail' }), ctx);
		const main = shell.createDiv({ cls: 'yearplan-main' });
		this.renderTopBar(main.createDiv({ cls: 'yearplan-topbar' }));
		const body = main.createDiv({ cls: `yearplan-body yearplan-mode-${this.state.mode}` });
		switch (this.state.mode) {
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

	private renderRail(rail: HTMLElement, ctx: ViewContext): void {
		const add = rail.createEl('button', { cls: 'mod-cta yearplan-new-task' });
		add.createSpan({ text: 'New task' });
		setIcon(add.createSpan({ cls: 'yearplan-new-task-icon' }), 'plus');
		add.addEventListener('click', () => this.capture());

		this.section(rail, 'section:periods', 'Periods', (el) => {
			const date = moment(this.date, ISO);
			for (const mode of VIEW_MODES) {
				const row = el.createDiv({ cls: 'yearplan-nav-row', attr: { role: 'button', tabindex: '0' } });
				row.toggleClass('is-active', mode === this.state.mode);
				setIcon(row.createSpan({ cls: 'yearplan-nav-icon' }), MODE_ICONS[mode]);
				row.createSpan({ cls: 'yearplan-nav-label', text: MODE_NAMES[mode] });
				const range = periodRange(date, mode);
				const open = [...tasksByDay(ctx.tasks.filter(isOpen), range).values()].reduce((n, ts) => n + ts.length, 0);
				if (open > 0) row.createSpan({ cls: 'yearplan-count', text: String(open) });
				row.addEventListener('click', () => this.goTo(mode, this.date));
			}
		});
		this.section(rail, 'section:goals', `Goals ${this.date.slice(0, 4)}`, (el) => renderGoalTree(el, ctx, () => this.render()));
	}

	private renderTopBar(bar: HTMLElement): void {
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
		today.addEventListener('click', () => this.goTo(this.state.mode, moment().format(ISO)));
		icon(nav, 'chevron-right', 'Next', () => this.step(1));
		bar.createDiv({ cls: 'yearplan-period-title', text: periodTitle(moment(this.date, ISO), this.state.mode) });
		bar.createDiv({ cls: 'yearplan-spacer' });

		const seg = bar.createDiv({ cls: 'yearplan-segmented', attr: { role: 'tablist' } });
		for (const mode of VIEW_MODES) {
			const b = seg.createEl('button', { cls: 'yearplan-segment', text: MODE_NAMES[mode], attr: { role: 'tab', 'aria-selected': String(mode === this.state.mode) } });
			b.toggleClass('is-active', mode === this.state.mode);
			b.addEventListener('click', () => this.goTo(mode, this.date));
		}
		icon(bar, 'notebook-pen', `Open the ${PERIOD_NAMES[this.state.mode]} note`, () => {
			void this.host.journal.openPeriodicNote(this.state.mode, moment(this.date, ISO), { newLeaf: true });
		});
	}

	private onKey(e: KeyboardEvent): void {
		const target = e.target as HTMLElement | null;
		if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		const n = Number.parseInt(e.key, 10);
		if (e.key === 'ArrowLeft') this.step(-1);
		else if (e.key === 'ArrowRight') this.step(1);
		else if (e.key === 't' || e.key === 'T') this.goTo(this.state.mode, moment().format(ISO));
		else if (e.key === 'n' || e.key === 'N') this.capture();
		else if (n >= 1 && n <= 5) this.goTo(VIEW_MODES[n - 1], this.date);
		else return;
		e.preventDefault();
	}
}

