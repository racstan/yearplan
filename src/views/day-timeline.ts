// Day and Week modes: the Time block timeline. Blocks are Tasks with an `HH:mm - HH:mm` range on their day; drag a
// block to move it (to another day too, in Week), drag its bottom edge to change the end, drop a Task on a column to
// place it, or tap an empty slot to pick a Task. Times are written back to the Task line.
// Layout and drag maths follow obsidian-day-planner (MIT); see `time-block.ts`.
import { Menu, setIcon } from 'obsidian';
import { attachReminderMenu } from './reminder-menu';
import { openTask } from './task-details';
import { isDone, type Task } from '../tasks/task';
import { taskDay } from './calendar';
import { dropTarget, renderEmpty, renderTaskPill, renderTaskRow, shortDate, droppedTask } from './render-task';
import {
	DEFAULT_BLOCK_MINUTES,
	formatTimeOfDay,
	formatTimeRange,
	minutesToOffset,
	moveRange,
	offsetToMinutes,
	parseTimeBlock,
	placeBlocks,
	resizeRange,
	snapMinutes,
	stripTimeRange,
	type TimeRange,
	type TimelineScale,
} from './time-block';
import type { ViewContext } from './view-context';

const SCALE: TimelineScale = { hourHeight: 48, startHour: 0 };
const SCROLL_TO_HOUR = 7;
const DRAG_THRESHOLD = 4;

interface Block extends TimeRange {
	id: string;
	task: Task;
	title: string;
}

function blocksFor(day: string, tasks: Task[]): Block[] {
	const out: Block[] = [];
	for (const task of tasks) {
		if (taskDay(task) !== day) continue;
		const parsed = parseTimeBlock(task.description, task.estimateMinutes);
		if (parsed) out.push({ id: `${task.path}:${task.lineNumber}`, task, title: parsed.title, start: parsed.start, end: parsed.end });
	}
	return out;
}

function unscheduledFor(day: string, tasks: Task[]): Task[] {
	return tasks.filter((t) => taskDay(t) === day && !parseTimeBlock(t.description, t.estimateMinutes));
}

/** The length a Task gets when first placed: its block length, its Effort estimate, or the default. */
function lengthOf(task: Task): number {
	const parsed = parseTimeBlock(task.description, task.estimateMinutes);
	if (parsed) return parsed.end - parsed.start;
	return task.estimateMinutes && task.estimateMinutes > 0 ? task.estimateMinutes : DEFAULT_BLOCK_MINUTES;
}

export function renderTimeline(el: HTMLElement, ctx: ViewContext, days: string[]): void {
	const single = days.length === 1;
	const wrap = el.createDiv({ cls: `yearplan-timeline-wrap ${single ? 'is-day' : 'is-week'}` });
	const main = wrap.createDiv({ cls: 'yearplan-timeline-main' });
	main.style.setProperty('--yearplan-days', String(days.length));

	if (!single) {
		const head = main.createDiv({ cls: 'yearplan-timeline-head' });
		head.createDiv({ cls: 'yearplan-timeline-gutter' });
		for (const day of days) {
			const h = head.createDiv({ cls: 'yearplan-timeline-dayhead' });
			h.toggleClass('is-today', day === ctx.today);
			const d = ctx.m(day, 'YYYY-MM-DD');
			h.createSpan({ cls: 'yearplan-timeline-dayname', text: d.format('ddd') });
			h.createSpan({ cls: 'yearplan-timeline-daynum', text: d.format('D') });
			h.addEventListener('click', () => ctx.goTo('day', day));
		}
		const allDay = main.createDiv({ cls: 'yearplan-timeline-allday' });
		allDay.createDiv({ cls: 'yearplan-timeline-gutter yearplan-muted', text: 'All day' });
		for (const day of days) {
			const cell = allDay.createDiv({ cls: 'yearplan-timeline-allday-cell' });
			for (const task of unscheduledFor(day, ctx.tasks)) renderTaskPill(cell, task, ctx);
			dropTarget(cell, ctx, (task) => void ctx.actions.reschedule(task, day));
			if (ctx.quickCapture) cell.addEventListener('dblclick', () => ctx.capture(day));
		}
	}

	const scroller = main.createDiv({ cls: 'yearplan-timeline-scroll' });
	const body = scroller.createDiv({ cls: 'yearplan-timeline-body' });
	const height = minutesToOffset(24 * 60, SCALE);
	body.style.setProperty('--yearplan-timeline-height', `${height}px`);
	body.style.setProperty('--yearplan-hour', `${SCALE.hourHeight}px`);

	const gutter = body.createDiv({ cls: 'yearplan-timeline-gutter yearplan-timeline-hours' });
	for (let h = SCALE.startHour; h < 24; h++) {
		const label = gutter.createDiv({ cls: 'yearplan-timeline-hour', text: h === 0 ? '' : formatTimeOfDay(h * 60) });
		label.style.top = `${minutesToOffset(h * 60, SCALE)}px`;
	}

	const columns: { day: string; el: HTMLElement }[] = [];
	for (const day of days) {
		const col = body.createDiv({ cls: 'yearplan-timeline-col' });
		col.toggleClass('is-today', day === ctx.today);
		columns.push({ day, el: col });
		renderColumn(col, day, ctx, columns);
	}
	if (days.includes(ctx.today)) renderNowLine(body, ctx);

	window.requestAnimationFrame(() => {
		scroller.scrollTop = minutesToOffset(SCROLL_TO_HOUR * 60, SCALE) - 12;
	});

	if (single) renderUnscheduled(wrap, days[0], ctx);
}

function renderNowLine(body: HTMLElement, ctx: ViewContext): void {
	const now = ctx.m();
	const line = body.createDiv({ cls: 'yearplan-now-line' });
	line.style.top = `${minutesToOffset(now.hours() * 60 + now.minutes(), SCALE)}px`;
}

function minutesAt(col: HTMLElement, clientY: number): number {
	const rect = col.getBoundingClientRect();
	return offsetToMinutes(clientY - rect.top, SCALE);
}

function renderColumn(col: HTMLElement, day: string, ctx: ViewContext, columns: { day: string; el: HTMLElement }[]): void {
	const blocks = blocksFor(day, ctx.tasks);
	const placing = placeBlocks(blocks);
	for (const block of blocks) renderBlock(col, block, placing.get(block.id) ?? { offsetPercent: 0, spanPercent: 100 }, day, ctx, columns);

	// Drop a Task from a list, pill or another app view: place it at the snapped time under the pointer.
	col.addEventListener('dragover', (e) => {
		if (!e.dataTransfer?.types.includes('application/x-yearplan-task')) return;
		e.preventDefault();
		col.addClass('is-drop-target');
	});
	col.addEventListener('dragleave', () => col.removeClass('is-drop-target'));
	col.addEventListener('drop', (e) => {
		col.removeClass('is-drop-target');
		const task = droppedTask(e, ctx);
		if (!task) return;
		e.preventDefault();
		const start = Math.max(0, snapMinutes(minutesAt(col, e.clientY)));
		const length = lengthOf(task);
		void ctx.actions.placeTimeBlock(task, day, { start: Math.min(start, 24 * 60 - length), end: Math.min(24 * 60, start + length) });
	});

	// Tap an empty slot: pick one of the day's unscheduled Tasks to put there, or make a new one (works on touch).
	col.addEventListener('click', (e) => {
		if (e.target !== col) return;
		const start = Math.max(0, Math.min(24 * 60 - 15, snapMinutes(minutesAt(col, e.clientY), 30)));
		const menu = new Menu();
		if (ctx.quickCapture) {
			menu.addItem((item) =>
				item
					.setTitle(`New task at ${formatTimeOfDay(start)}`)
					.setIcon('plus')
					.onClick(() => ctx.capture(day, `${formatTimeRange({ start, end: start + DEFAULT_BLOCK_MINUTES })} `)),
			);
		}
		const open = unscheduledFor(day, ctx.tasks).filter((t) => !isDone(t));
		if (open.length && ctx.quickCapture) menu.addSeparator();
		for (const task of open) {
			menu.addItem((item) =>
				item
					.setTitle(stripTimeRange(task.description) || task.description)
					.setIcon('clock')
					.onClick(() => void ctx.actions.placeTimeBlock(task, day, { start, end: Math.min(24 * 60, start + lengthOf(task)) })),
			);
		}
		menu.showAtMouseEvent(e);
	});
}

function renderBlock(
	col: HTMLElement,
	block: Block,
	place: { offsetPercent: number; spanPercent: number },
	day: string,
	ctx: ViewContext,
	columns: { day: string; el: HTMLElement }[],
): void {
	const el = col.createDiv({ cls: 'yearplan-block' });
	el.toggleClass('is-done', isDone(block.task));
	const position = (range: TimeRange) => {
		el.style.top = `${minutesToOffset(range.start, SCALE)}px`;
		el.style.height = `${Math.max(16, minutesToOffset(range.end, SCALE) - minutesToOffset(range.start, SCALE))}px`;
	};
	position(block);
	el.style.left = `${place.offsetPercent}%`;
	el.style.width = `${place.spanPercent}%`;
	el.setAttr('aria-label', `${formatTimeRange(block)} ${block.title}`);
	const inner = el.createDiv({ cls: 'yearplan-block-inner' });
	inner.createDiv({ cls: 'yearplan-block-title', text: block.title || block.task.description });
	const time = inner.createDiv({ cls: 'yearplan-block-time', text: formatTimeRange(block).replace(' - ', '–') });
	if (!isDone(block.task)) attachReminderMenu(el, block.task, ctx);
	const handle = el.createDiv({ cls: 'yearplan-block-handle', attr: { 'aria-label': 'Drag to change the end' } });

	// Move (whole block) or resize (bottom handle) with pointer events, so mouse, pen and touch all work.
	const startDrag = (e: PointerEvent, mode: 'move' | 'resize') => {
		if (e.button !== 0) return;
		e.preventDefault();
		e.stopPropagation();
		const startY = e.clientY;
		const startX = e.clientX;
		let moved = false;
		let range: TimeRange = { start: block.start, end: block.end };
		let targetDay = day;
		el.setPointerCapture(e.pointerId);
		const onMove = (ev: PointerEvent) => {
			const dy = ev.clientY - startY;
			if (!moved && Math.abs(dy) < DRAG_THRESHOLD && Math.abs(ev.clientX - startX) < DRAG_THRESHOLD) return;
			if (!moved) {
				moved = true;
				el.addClass('is-dragging');
			}
			const delta = (dy * 60) / SCALE.hourHeight;
			range = mode === 'move' ? moveRange(block, delta) : resizeRange(block, delta);
			position(range);
			time.setText(formatTimeRange(range).replace(' - ', '–'));
			if (mode === 'move' && columns.length > 1) {
				const over = columns.find((c) => {
					const r = c.el.getBoundingClientRect();
					return ev.clientX >= r.left && ev.clientX < r.right;
				});
				if (over && over.day !== targetDay) {
					targetDay = over.day;
					el.style.transform = `translateX(${over.el.getBoundingClientRect().left - col.getBoundingClientRect().left}px)`;
				}
			}
		};
		const onUp = (ev: PointerEvent) => {
			el.releasePointerCapture(e.pointerId);
			el.removeEventListener('pointermove', onMove);
			el.removeEventListener('pointerup', onUp);
			el.removeEventListener('pointercancel', onUp);
			el.removeClass('is-dragging');
			if (!moved) {
				if (mode === 'move') openTask(block.task, ctx, ev);
				return;
			}
			if (range.start === block.start && range.end === block.end && targetDay === day) return;
			void ctx.actions.placeTimeBlock(block.task, targetDay, range);
		};
		el.addEventListener('pointermove', onMove);
		el.addEventListener('pointerup', onUp);
		el.addEventListener('pointercancel', onUp);
	};
	el.addEventListener('pointerdown', (e) => startDrag(e, 'move'));
	handle.addEventListener('pointerdown', (e) => startDrag(e, 'resize'));
}

function renderUnscheduled(wrap: HTMLElement, day: string, ctx: ViewContext): void {
	const side = wrap.createDiv({ cls: 'yearplan-unscheduled' });
	const head = side.createDiv({ cls: 'yearplan-section-label' });
	setIcon(head.createSpan({ cls: 'yearplan-section-icon' }), 'list-todo');
	head.createSpan({ text: `Unscheduled · ${shortDate(ctx, day)}` });
	const tasks = unscheduledFor(day, ctx.tasks);
	if (tasks.length === 0) {
		renderEmpty(side, 'calendar-check', 'Nothing planned for this day', ctx, day);
		return;
	}
	side.createDiv({ cls: 'yearplan-muted yearplan-hint', text: 'Drag a task onto the timeline, or tap a free slot.' });
	for (const task of tasks) renderTaskRow(side, task, ctx, { draggable: true });
}
