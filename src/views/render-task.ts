// Shared DOM pieces of the yearplan view: Task rows with chips, calendar pills, progress bars, empty states.
import { setIcon } from 'obsidian';
import { isDone, type Priority, type Task } from '../tasks/task';
import { formatEstimate } from '../tasks/fields';
import { blockersOf, progressOf } from '../tasks/hierarchy';
import { formatRunning, runningMinutes } from '../tasks/time-tracking';
import { formatTimeRange, parseTimeBlock, stripTimeRange } from './time-block';
import type { ViewContext } from './view-context';
import { attachReminderMenu, showReminderMenu } from './reminder-menu';
import { openTask } from './task-details';

const PRIORITY_GLYPH: Partial<Record<Priority, string>> = { highest: '!!!', high: '!!', medium: '!', low: '↓', lowest: '↓↓' };

export function shortDate(ctx: ViewContext, iso: string): string {
	return ctx.m(iso, 'YYYY-MM-DD').format('ddd D MMM');
}

function chip(parent: HTMLElement, kind: string, icon: string, text: string): HTMLElement {
	const el = parent.createSpan({ cls: `yearplan-chip yearplan-chip-${kind}` });
	setIcon(el.createSpan({ cls: 'yearplan-chip-icon' }), icon);
	el.createSpan({ text });
	return el;
}

/** A checkbox that completes the Task in its note. */
export function checkbox(parent: HTMLElement, task: Task, ctx: ViewContext): HTMLInputElement {
	const box = parent.createEl('input', { cls: 'task-list-item-checkbox yearplan-check', type: 'checkbox' });
	box.checked = isDone(task);
	box.disabled = isDone(task);
	box.addEventListener('click', (e) => e.stopPropagation());
	box.addEventListener('change', () => void ctx.actions.complete(task));
	return box;
}

/** A list row: checkbox, text, priority glyph, then a line of chips. Click opens the Task's line. */
export function renderTaskRow(parent: HTMLElement, task: Task, ctx: ViewContext, opts: { draggable?: boolean } = {}): HTMLElement {
	const row = parent.createDiv({ cls: 'yearplan-task-row' });
	row.toggleClass('is-done', isDone(task));
	checkbox(row, task, ctx);
	const body = row.createDiv({ cls: 'yearplan-task-body' });
	const top = body.createDiv({ cls: 'yearplan-task-line' });
	top.createSpan({ cls: 'yearplan-task-text', text: stripTimeRange(task.description) || task.description });
	const glyph = PRIORITY_GLYPH[task.priority];
	if (glyph) top.createSpan({ cls: `yearplan-priority yearplan-priority-${task.priority}`, text: glyph, attr: { 'aria-label': `Priority: ${task.priority}` } });
	const chips = body.createDiv({ cls: 'yearplan-chips' });
	const block = parseTimeBlock(task.description, task.estimateMinutes);
	if (block) chip(chips, 'time', 'clock', formatTimeRange(block).replace(' - ', '–'));
	if (task.dueDate) {
		const overdue = !isDone(task) && task.dueDate < ctx.today;
		const soon = !overdue && ctx.m(task.dueDate, 'YYYY-MM-DD').diff(ctx.m(ctx.today, 'YYYY-MM-DD'), 'days') <= 2;
		if (overdue) chip(chips, 'overdue', 'calendar-x', `Overdue · ${shortDate(ctx, task.dueDate)}`);
		else chip(chips, soon ? 'due-soon' : 'due', 'calendar', `Due ${shortDate(ctx, task.dueDate)}`);
	}
	if (task.scheduledDate) chip(chips, 'scheduled', 'calendar-clock', shortDate(ctx, task.scheduledDate));
	if (task.startDate) chip(chips, 'start', 'play', `Start ${shortDate(ctx, task.startDate)}`);
	if (task.estimateMinutes !== null) chip(chips, 'estimate', 'timer', formatEstimate(task.estimateMinutes));
	if (ctx.reminders && task.reminders.length > 0) chip(chips, 'reminder', 'bell', String(task.reminders.length));
	taskChips(chips, task, ctx);
	if (chips.childElementCount === 0) chips.remove();
	if (ctx.reminders && !isDone(task)) {
		const bell = row.createDiv({ cls: 'clickable-icon yearplan-remind-btn', attr: { 'aria-label': 'Add reminder' } });
		setIcon(bell, 'bell-plus');
		bell.addEventListener('click', (e) => {
			e.stopPropagation();
			showReminderMenu(task, ctx, e);
		});
	}
	if (!isDone(task)) attachReminderMenu(row, task, ctx);
	row.addEventListener('click', (e) => openTask(task, ctx, e));
	if (opts.draggable) makeDraggable(row, task);
	return row;
}

/** The chips of the extras: subtask progress, Blocked, spent and running time. Each shows only while its switch is on. */
function taskChips(chips: HTMLElement, task: Task, ctx: ViewContext): void {
	if (ctx.subtasks) {
		const { done, total } = progressOf(task, ctx.tasks);
		if (total > 0) chip(chips, 'subtasks', 'list-checks', `${done}/${total}`).setAttr('aria-label', `${done} of ${total} subtasks done`);
	}
	if (ctx.dependencies && !isDone(task)) {
		const blockers = blockersOf(task, ctx.tasks);
		if (blockers.length > 0) chip(chips, 'blocked', 'lock', 'Blocked').setAttr('aria-label', `Blocked by: ${blockers.map((b) => b.description).join(', ')}`);
	}
	if (ctx.timeTracking) {
		if (task.clockStart) chip(chips, 'clocked', 'alarm-clock', `⏱ ${formatRunning(runningMinutes(task, new Date()))}`).setAttr('aria-label', 'Clocked in');
		else if (task.spentMinutes !== null) chip(chips, 'spent', 'hourglass', formatEstimate(task.spentMinutes)).setAttr('aria-label', 'Time spent');
	}
}

/** A one-line pill for calendar cells. */
export function renderTaskPill(parent: HTMLElement, task: Task, ctx: ViewContext): HTMLElement {
	const pill = parent.createDiv({ cls: `yearplan-pill yearplan-pill-${task.priority}` });
	pill.toggleClass('is-done', isDone(task));
	pill.toggleClass('is-overdue', !isDone(task) && task.dueDate !== null && task.dueDate < ctx.today);
	pill.setText(stripTimeRange(task.description) || task.description);
	pill.setAttr('aria-label', task.description);
	pill.addEventListener('click', (e) => {
		e.stopPropagation();
		openTask(task, ctx, e);
	});
	makeDraggable(pill, task);
	if (!isDone(task)) attachReminderMenu(pill, task, ctx);
	return pill;
}

/** Dragging a Task carries its location, so calendar days and the timeline can take it. */
export const TASK_DRAG_TYPE = 'application/x-yearplan-task';

export function makeDraggable(el: HTMLElement, task: Task): void {
	el.draggable = true;
	el.addEventListener('dragstart', (e) => {
		e.dataTransfer?.setData(TASK_DRAG_TYPE, JSON.stringify({ path: task.path, line: task.lineNumber }));
		e.dataTransfer?.setData('text/plain', task.description);
		el.addClass('is-dragging');
	});
	el.addEventListener('dragend', () => el.removeClass('is-dragging'));
}

/** The Task a drop carries, looked up in the current Tasks. */
export function droppedTask(e: DragEvent, ctx: ViewContext): Task | null {
	const raw = e.dataTransfer?.getData(TASK_DRAG_TYPE);
	if (!raw) return null;
	try {
		const { path, line } = JSON.parse(raw) as { path: string; line: number };
		return ctx.tasks.find((t) => t.path === path && t.lineNumber === line) ?? null;
	} catch {
		return null;
	}
}

/** Lets `el` take dropped Tasks; `onDrop` gets the Task and the event. */
export function dropTarget(el: HTMLElement, ctx: ViewContext, onDrop: (task: Task, e: DragEvent) => void): void {
	el.addEventListener('dragover', (e) => {
		if (!e.dataTransfer?.types.includes(TASK_DRAG_TYPE)) return;
		e.preventDefault();
		el.addClass('is-drop-target');
	});
	el.addEventListener('dragleave', () => el.removeClass('is-drop-target'));
	el.addEventListener('drop', (e) => {
		el.removeClass('is-drop-target');
		const task = droppedTask(e, ctx);
		if (!task) return;
		e.preventDefault();
		onDrop(task, e);
	});
}

export function renderEmpty(parent: HTMLElement, icon: string, text: string, ctx?: ViewContext, date?: string): HTMLElement {
	const el = parent.createDiv({ cls: 'yearplan-empty' });
	setIcon(el.createDiv({ cls: 'yearplan-empty-icon' }), icon);
	el.createDiv({ text });
	if (ctx?.quickCapture) {
		const btn = el.createEl('button', { cls: 'yearplan-text-button', text: 'New task' });
		btn.addEventListener('click', () => ctx.capture(date));
	}
	return el;
}
