// Month mode: a calendar grid of whole weeks; each day shows up to three Task pills, then "+N more".
import { monthGrid, tasksByDay, weekdayNames } from './calendar';
import { dropTarget, renderTaskPill } from './render-task';
import type { ViewContext } from './view-context';

const MAX_PILLS = 3;

export function renderMonth(el: HTMLElement, ctx: ViewContext): void {
	const date = ctx.m(ctx.date, 'YYYY-MM-DD');
	const weeks = monthGrid(date);
	const range = { from: weeks[0][0].date, to: weeks[weeks.length - 1][6].date };
	const byDay = tasksByDay(ctx.tasks, range);
	const grid = el.createDiv({ cls: 'yearplan-month' });
	grid.style.setProperty('--yearplan-weeks', String(weeks.length));
	for (const name of weekdayNames(ctx.m)) grid.createDiv({ cls: 'yearplan-month-head', text: name });
	const deadlines = new Set(ctx.tree.goals.map((g) => g.task.dueDate).filter(Boolean));
	for (const day of weeks.flat()) {
		const cell = grid.createDiv({ cls: 'yearplan-month-cell' });
		cell.toggleClass('is-outside', !day.inMonth);
		cell.toggleClass('is-weekend', day.weekend);
		cell.toggleClass('is-today', day.date === ctx.today);
		const num = cell.createDiv({ cls: 'yearplan-month-num' });
		num.createSpan({ cls: 'yearplan-month-num-text', text: String(day.day) });
		if (deadlines.has(day.date)) num.createSpan({ cls: 'yearplan-deadline-dot', attr: { 'aria-label': 'Goal due' } });
		num.addEventListener('click', (e) => {
			e.stopPropagation();
			ctx.goTo('day', day.date);
		});
		const tasks = byDay.get(day.date) ?? [];
		for (const task of tasks.slice(0, MAX_PILLS)) renderTaskPill(cell, task, ctx);
		if (tasks.length > MAX_PILLS) {
			const more = cell.createDiv({ cls: 'yearplan-more', text: `+${tasks.length - MAX_PILLS} more` });
			more.addEventListener('click', (e) => {
				e.stopPropagation();
				ctx.goTo('day', day.date);
			});
		}
		cell.addEventListener('dblclick', () => ctx.capture(day.date));
		dropTarget(cell, ctx, (task) => void ctx.actions.reschedule(task, day.date));
	}
}
