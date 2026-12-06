// The Goals section of the rail: Year Goals → Milestones → Tasks, each fold remembered, with progress bars.
import { setIcon } from 'obsidian';
import type { GoalNode, MilestoneNode } from './goal-tree';
import { checkbox, renderProgress } from './render-task';
import type { Task } from '../tasks/task';
import { isDone } from '../tasks/task';
import { stripTimeRange } from './time-block';
import type { ViewContext } from './view-context';

const keyOf = (task: Task) => `node:${task.path}:${task.lineNumber}`;

function caret(row: HTMLElement, folded: boolean, hasChildren: boolean, onToggle: () => void): void {
	const btn = row.createSpan({ cls: 'yearplan-caret clickable-icon' });
	if (!hasChildren) {
		btn.addClass('is-empty');
		return;
	}
	setIcon(btn, folded ? 'chevron-right' : 'chevron-down');
	btn.setAttr('aria-label', folded ? 'Expand' : 'Collapse');
	btn.addEventListener('click', (e) => {
		e.stopPropagation();
		onToggle();
	});
}

function nodeRow(parent: HTMLElement, task: Task, icon: string, done: number, total: number, ctx: ViewContext, hasChildren: boolean, onToggle: () => void): HTMLElement {
	const node = parent.createDiv({ cls: 'yearplan-tree-node' });
	const row = node.createDiv({ cls: 'yearplan-tree-row' });
	row.toggleClass('is-done', isDone(task));
	caret(row, ctx.isFolded(keyOf(task)), hasChildren, onToggle);
	setIcon(row.createSpan({ cls: 'yearplan-tree-icon' }), icon);
	row.createSpan({ cls: 'yearplan-tree-text', text: task.description });
	row.createSpan({ cls: 'yearplan-count', text: `${done}/${total}` });
	row.addEventListener('click', (e) => void ctx.actions.open(task, e.ctrlKey || e.metaKey));
	return node;
}

function renderMilestone(parent: HTMLElement, m: MilestoneNode, ctx: ViewContext, rerender: () => void): void {
	const key = keyOf(m.task);
	const node = nodeRow(parent, m.task, 'flag', m.progress.done, m.progress.total, ctx, m.tasks.length > 0, () => {
		ctx.setFolded(key, !ctx.isFolded(key));
		rerender();
	});
	node.addClass('is-milestone');
	renderProgress(node, m.progress);
	if (ctx.isFolded(key) || m.tasks.length === 0) return;
	const kids = node.createDiv({ cls: 'yearplan-tree-children' });
	for (const t of m.tasks) renderLeaf(kids, t, ctx);
}

function renderLeaf(parent: HTMLElement, task: Task, ctx: ViewContext): void {
	const row = parent.createDiv({ cls: 'yearplan-tree-row is-leaf' });
	row.toggleClass('is-done', isDone(task));
	row.createSpan({ cls: 'yearplan-caret is-empty' });
	checkbox(row, task, ctx);
	row.createSpan({ cls: 'yearplan-tree-text', text: stripTimeRange(task.description) || task.description });
	row.addEventListener('click', (e) => void ctx.actions.open(task, e.ctrlKey || e.metaKey));
}

function renderGoal(parent: HTMLElement, g: GoalNode, ctx: ViewContext, rerender: () => void): void {
	const key = keyOf(g.task);
	const hasChildren = g.milestones.length + g.tasks.length > 0;
	const node = nodeRow(parent, g.task, 'target', g.progress.done, g.progress.total, ctx, hasChildren, () => {
		ctx.setFolded(key, !ctx.isFolded(key));
		rerender();
	});
	node.addClass('is-goal');
	renderProgress(node, g.progress);
	if (ctx.isFolded(key) || !hasChildren) return;
	const kids = node.createDiv({ cls: 'yearplan-tree-children' });
	for (const m of g.milestones) renderMilestone(kids, m, ctx, rerender);
	for (const t of g.tasks) renderLeaf(kids, t, ctx);
}

/** Draws the goal tree into `el`; `rerender` redraws it after a fold changes. */
export function renderGoalTree(el: HTMLElement, ctx: ViewContext, rerender: () => void): void {
	const { goals, looseMilestones } = ctx.tree;
	if (goals.length === 0 && looseMilestones.length === 0) {
		el.createDiv({ cls: 'yearplan-muted yearplan-tree-empty', text: 'No Goals yet. Add tasks to the Yearly note to set this Year’s Goals.' });
		return;
	}
	for (const g of goals) renderGoal(el, g, ctx, rerender);
	if (looseMilestones.length) {
		el.createDiv({ cls: 'yearplan-tree-subhead yearplan-muted', text: 'Milestones without a Goal' });
		for (const m of looseMilestones) renderMilestone(el, m, ctx, rerender);
	}
}
