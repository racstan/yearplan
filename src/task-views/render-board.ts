// Thin DOM layer: the Board view, cards in columns by status or priority. Dropping a card on another column (or
// choosing "Move to…" from its menu, for touch screens) changes the Task in its note.
import { Menu, setIcon } from 'obsidian';
import { formatEstimate } from '../tasks/fields';
import { isDone, type Priority, type Task } from '../tasks/task';
import { dropTarget, makeDraggable, renderEmpty, shortDate } from '../views/render-task';
import { openTask } from '../views/task-details';
import { stripTimeRange } from '../views/time-block';
import type { ViewContext } from '../views/view-context';
import { BOARD_DONE_DAYS, boardColumns, columnKeyOf, type BoardColumn, type BoardGroup } from './board-model';
import { taskViewDef } from './task-views';

const GLYPH: Partial<Record<Priority, string>> = { highest: '!!!', high: '!!', medium: '!', low: '↓', lowest: '↓↓' };
const GROUP_NAMES: Record<BoardGroup, string> = { status: 'Status', priority: 'Priority' };

export function renderBoard(body: HTMLElement, ctx: ViewContext): void {
	const by = ctx.view.boardBy;
	const bar = body.createDiv({ cls: 'yearplan-board-bar' });
	bar.createSpan({ cls: 'yearplan-board-label', text: 'Group by' });
	const seg = bar.createDiv({ cls: 'yearplan-segment', attr: { role: 'group' } });
	for (const g of ['status', 'priority'] as const) {
		const b = seg.createEl('button', { cls: 'yearplan-segment-button', text: GROUP_NAMES[g], attr: { 'aria-pressed': String(g === by) } });
		b.toggleClass('is-active', g === by);
		b.addEventListener('click', () => {
			if (g !== by) ctx.patchView({ boardBy: g });
		});
	}
	const columns = boardColumns(ctx.tasks, by, ctx.today);
	if (columns.every((c) => c.tasks.length === 0)) {
		renderEmpty(body, taskViewDef('board').icon, taskViewDef('board').empty);
		return;
	}
	const cols = body.createDiv({ cls: 'yearplan-board' });
	for (const c of columns) renderColumn(cols, c, columns, by, ctx);
}

/** Applies a column's change to `task`. */
function move(task: Task, col: BoardColumn, ctx: ViewContext): void {
	if ('status' in col.set) void ctx.actions.setStatus(task, col.set.status);
	else void ctx.actions.setPriority(task, col.set.priority);
}

function renderColumn(parent: HTMLElement, col: BoardColumn, all: BoardColumn[], by: BoardGroup, ctx: ViewContext): void {
	const el = parent.createDiv({ cls: 'yearplan-board-col' });
	const head = el.createDiv({ cls: 'yearplan-board-head' });
	head.createSpan({ cls: 'yearplan-board-title', text: col.label });
	head.createSpan({ cls: 'yearplan-count', text: String(col.tasks.length) });
	if (col.key === 'done') head.createSpan({ cls: 'yearplan-board-hint', text: `last ${BOARD_DONE_DAYS} days` });
	const cards = el.createDiv({ cls: 'yearplan-board-cards' });
	if (col.tasks.length === 0) cards.createDiv({ cls: 'yearplan-board-none', text: 'No tasks' });
	for (const t of col.tasks) renderCard(cards, t, all, by, ctx);
	dropTarget(el, ctx, (task) => {
		if (columnKeyOf(task, by) !== col.key) move(task, col, ctx);
	});
}

function renderCard(parent: HTMLElement, t: Task, all: BoardColumn[], by: BoardGroup, ctx: ViewContext): void {
	const card = parent.createDiv({ cls: 'yearplan-board-card' });
	card.toggleClass('is-done', isDone(t));
	const top = card.createDiv({ cls: 'yearplan-task-line' });
	top.createSpan({ cls: 'yearplan-task-text', text: stripTimeRange(t.description) || t.description });
	const glyph = GLYPH[t.priority];
	if (glyph) top.createSpan({ cls: `yearplan-priority yearplan-priority-${t.priority}`, text: glyph, attr: { 'aria-label': `Priority: ${t.priority}` } });
	const more = top.createDiv({ cls: 'clickable-icon yearplan-card-more', attr: { 'aria-label': 'Move to…', role: 'button', tabindex: '0' } });
	setIcon(more, 'more-horizontal');
	const menu = (e: MouseEvent) => {
		e.preventDefault();
		e.stopPropagation();
		const m = new Menu();
		for (const c of all) {
			if (c.key === columnKeyOf(t, by)) continue;
			m.addItem((i) => i.setTitle(`Move to ${c.label}`).onClick(() => move(t, c, ctx)));
		}
		m.showAtMouseEvent(e);
	};
	more.addEventListener('click', menu);
	card.addEventListener('contextmenu', menu);
	const chips = card.createDiv({ cls: 'yearplan-chips' });
	const chip = (kind: string, icon: string, text: string) => {
		const c = chips.createSpan({ cls: `yearplan-chip yearplan-chip-${kind}` });
		setIcon(c.createSpan({ cls: 'yearplan-chip-icon' }), icon);
		c.createSpan({ text });
	};
	if (t.dueDate) chip(!isDone(t) && t.dueDate < ctx.today ? 'overdue' : 'due', 'calendar', shortDate(ctx, t.dueDate));
	if (t.scheduledDate) chip('scheduled', 'calendar-clock', shortDate(ctx, t.scheduledDate));
	if (t.startDate) chip('start', 'play', shortDate(ctx, t.startDate));
	if (t.estimateMinutes !== null) chip('estimate', 'timer', formatEstimate(t.estimateMinutes));
	if (chips.childElementCount === 0) chips.remove();
	card.addEventListener('click', (e) => openTask(t, ctx, e));
	makeDraggable(card, t);
}
