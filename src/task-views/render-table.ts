// Thin DOM layer: the Table view, a plain <table> of Tasks with sortable headers, a filter box and a Show done switch.
import { setIcon } from 'obsidian';
import { formatEstimate } from '../tasks/fields';
import { isDone, type Task } from '../tasks/task';
import { checkbox, renderEmpty, shortDate } from '../views/render-task';
import { openTask } from '../views/task-details';
import { stripTimeRange } from '../views/time-block';
import type { ViewContext } from '../views/view-context';
import { tableQueryText } from '../query/saved-filters';
import { noteName, nextSort, PRIORITY_LABELS, STATUS_LABELS, tableRows, type TableSortKey } from './table-model';
import { taskViewDef } from './task-views';

const COLUMNS: readonly { key: TableSortKey | null; label: string; cls: string }[] = [
	{ key: null, label: '', cls: 'check' },
	{ key: 'task', label: 'Task', cls: 'task' },
	{ key: 'status', label: 'Status', cls: 'status' },
	{ key: 'priority', label: 'Priority', cls: 'priority' },
	{ key: 'scheduled', label: 'Scheduled', cls: 'date' },
	{ key: 'due', label: 'Due', cls: 'date' },
	{ key: 'start', label: 'Start', cls: 'date' },
	{ key: 'estimate', label: 'Estimate', cls: 'estimate' },
	{ key: 'tags', label: 'Tags', cls: 'tags' },
	{ key: 'note', label: 'Note', cls: 'note' },
];

export function renderTable(body: HTMLElement, ctx: ViewContext): void {
	let filter = '';
	const bar = body.createDiv({ cls: 'yearplan-table-bar' });
	const input = bar.createEl('input', { cls: 'yearplan-table-filter', type: 'search', placeholder: 'Filter by text, tag or note' });
	const toggle = bar.createEl('label', { cls: 'yearplan-table-showdone' });
	const box = toggle.createEl('input', { type: 'checkbox' });
	box.checked = ctx.view.tableShowDone;
	toggle.createSpan({ text: 'Show done' });
	if (ctx.saveFilter) {
		const save = bar.createEl('button', { cls: 'yearplan-text-button', text: 'Save as filter' });
		save.addEventListener('click', () => ctx.saveFilter?.(tableQueryText(filter, ctx.view.tableSort, ctx.view.tableDir, ctx.view.tableShowDone)));
	}
	const holder = body.createDiv({ cls: 'yearplan-table-wrap' });

	const draw = () => {
		holder.empty();
		const rows = tableRows(ctx.tasks, { sort: ctx.view.tableSort, dir: ctx.view.tableDir, showDone: ctx.view.tableShowDone, filter });
		if (rows.length === 0) {
			renderEmpty(holder, taskViewDef('table').icon, filter ? 'No task matches the filter' : taskViewDef('table').empty);
			return;
		}
		const table = holder.createEl('table', { cls: 'yearplan-table' });
		const head = table.createEl('thead').createEl('tr');
		for (const c of COLUMNS) {
			const th = head.createEl('th', { cls: `yearplan-col-${c.cls}`, text: c.label });
			if (!c.key) continue;
			const key = c.key;
			const active = ctx.view.tableSort === key;
			th.addClass('is-sortable');
			th.toggleClass('is-sorted', active);
			th.setAttr('aria-sort', active ? (ctx.view.tableDir === 'asc' ? 'ascending' : 'descending') : 'none');
			if (active) setIcon(th.createSpan({ cls: 'yearplan-sort-icon' }), ctx.view.tableDir === 'asc' ? 'arrow-up' : 'arrow-down');
			th.setAttr('tabindex', '0');
			const sort = () => {
				const n = nextSort(ctx.view.tableSort, ctx.view.tableDir, key);
				ctx.patchView({ tableSort: n.sort, tableDir: n.dir }, false);
				draw();
			};
			th.addEventListener('click', sort);
			th.addEventListener('keydown', (e) => {
				if (e.key === 'Enter' || e.key === ' ') {
					e.preventDefault();
					sort();
				}
			});
		}
		const tbody = table.createEl('tbody');
		for (const t of rows) renderRow(tbody, t, ctx);
	};

	input.addEventListener('input', () => {
		filter = input.value;
		draw();
	});
	box.addEventListener('change', () => {
		ctx.patchView({ tableShowDone: box.checked }, false);
		draw();
	});
	draw();
}

function renderRow(tbody: HTMLElement, t: Task, ctx: ViewContext): void {
	const tr = tbody.createEl('tr', { cls: 'yearplan-table-row' });
	tr.toggleClass('is-done', isDone(t));
	checkbox(tr.createEl('td', { cls: 'yearplan-col-check' }), t, ctx);
	tr.createEl('td', { cls: 'yearplan-col-task yearplan-task-text', text: stripTimeRange(t.description) || t.description });
	tr.createEl('td', { cls: 'yearplan-col-status', text: STATUS_LABELS[t.status.type] });
	const p = tr.createEl('td', { cls: 'yearplan-col-priority' });
	if (t.priority !== 'none') p.createSpan({ cls: `yearplan-priority yearplan-priority-${t.priority}`, text: PRIORITY_LABELS[t.priority] });
	for (const d of [t.scheduledDate, t.dueDate, t.startDate]) tr.createEl('td', { cls: 'yearplan-col-date', text: d ? shortDate(ctx, d) : '' });
	tr.createEl('td', { cls: 'yearplan-col-estimate', text: t.estimateMinutes !== null ? formatEstimate(t.estimateMinutes) : '' });
	tr.createEl('td', { cls: 'yearplan-col-tags', text: t.tags.join(' ') });
	tr.createEl('td', { cls: 'yearplan-col-note', text: noteName(t.path), attr: { title: t.path } });
	tr.addEventListener('click', (e) => openTask(t, ctx, e));
}
