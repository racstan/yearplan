// Thin DOM layer: the body of a list task view: foldable groups of Task rows, or an empty state.
import { setIcon } from 'obsidian';
import { renderEvents, type EventsEnv } from '../events/render-events';
import { renderBoard } from './render-board';
import { renderHabits } from './render-habits';
import { renderRoadmap } from './render-roadmap';
import { renderTable } from './render-table';
import { renderEmpty, renderTaskRow } from '../views/render-task';
import type { ViewContext } from '../views/view-context';
import { taskViewDef, taskViewGroups, type TaskViewGroup, type TaskViewId, type TaskViewOptions } from './task-views';

/** The heading of a group: a day group shows a weekday and date, others their label. */
function groupLabel(ctx: ViewContext, g: TaskViewGroup): string {
	if (!g.date) return g.label;
	const day = ctx.m(g.date, 'YYYY-MM-DD').format('dddd D MMM');
	return g.date === ctx.today ? `Today · ${day}` : day;
}

export function renderTaskView(body: HTMLElement, ctx: ViewContext, id: TaskViewId, opts: TaskViewOptions, events?: EventsEnv): void {
	const kind = taskViewDef(id).kind;
	if (kind === 'table') return renderTable(body, ctx);
	if (kind === 'board') return renderBoard(body, ctx);
	if (kind === 'roadmap') return renderRoadmap(body, ctx);
	if (kind === 'habits') return renderHabits(body, ctx);
	if (kind === 'events') return events ? renderEvents(body, ctx, events) : undefined;
	renderTaskGroups(body, ctx, `tv:${id}`, taskViewGroups(id, ctx.tasks, ctx.today, opts), taskViewDef(id).icon, taskViewDef(id).empty);
}

/** Foldable groups of Task rows, or an empty state. Fold state is remembered under `prefix`. */
export function renderTaskGroups(body: HTMLElement, ctx: ViewContext, prefix: string, groups: TaskViewGroup[], emptyIcon: string, emptyText: string): void {
	if (groups.length === 0) {
		renderEmpty(body, emptyIcon, emptyText);
		return;
	}
	// One group without a name (an ungrouped query): just the rows, no heading.
	if (groups.length === 1 && groupLabel(ctx, groups[0]) === '') {
		const rows = body.createDiv({ cls: 'yearplan-tv-rows' });
		for (const t of groups[0].tasks) renderTaskRow(rows, t, ctx);
		return;
	}
	for (const g of groups) {
		const key = `${prefix}:${g.key}`;
		const folded = ctx.isFolded(key);
		const sec = body.createDiv({ cls: 'yearplan-tv-group' });
		sec.toggleClass('is-overdue', g.key === 'overdue');
		const head = sec.createDiv({ cls: 'yearplan-tv-head', attr: { role: 'button', tabindex: '0', 'aria-expanded': String(!folded) } });
		setIcon(head.createSpan({ cls: 'yearplan-caret' }), folded ? 'chevron-right' : 'chevron-down');
		head.createSpan({ cls: 'yearplan-tv-title', text: groupLabel(ctx, g) });
		head.createSpan({ cls: 'yearplan-count', text: String(g.tasks.length) });
		const toggle = () => {
			// setFolded does not redraw; flip the group here.
			const now = !ctx.isFolded(key);
			ctx.setFolded(key, now);
			sec.querySelector('.yearplan-tv-rows')?.toggleClass('is-hidden', now);
			head.setAttr('aria-expanded', String(!now));
			setIcon(head.querySelector('.yearplan-caret') as HTMLElement, now ? 'chevron-right' : 'chevron-down');
		};
		head.addEventListener('click', toggle);
		head.addEventListener('keydown', (e) => {
			if (e.key === 'Enter' || e.key === ' ') {
				e.preventDefault();
				toggle();
			}
		});
		const rows = sec.createDiv({ cls: 'yearplan-tv-rows' });
		rows.toggleClass('is-hidden', folded);
		for (const t of g.tasks) renderTaskRow(rows, t, ctx);
	}
}
