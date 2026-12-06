// Year mode: 12 month cards with a Task-density heat map and Goal deadlines, then a strip of Goal deadlines.
import { setIcon } from 'obsidian';
import { densityLevel, weekdayNames, yearModel } from './calendar';
import { goalDeadlines } from './goal-tree';
import { shortDate } from './render-task';
import type { ViewContext } from './view-context';

export function renderYear(el: HTMLElement, ctx: ViewContext): void {
	const year = Number(ctx.date.slice(0, 4));
	const deadlines = goalDeadlines(ctx.tree);
	const months = yearModel(ctx.m, year, ctx.tasks, deadlines);
	const names = weekdayNames(ctx.m).map((n) => n.slice(0, 1));
	const grid = el.createDiv({ cls: 'yearplan-year-grid' });
	for (const month of months) {
		const card = grid.createDiv({ cls: 'yearplan-month-card' });
		const head = card.createDiv({ cls: 'yearplan-month-card-title', text: month.name });
		head.setAttr('role', 'button');
		head.setAttr('tabindex', '0');
		head.addEventListener('click', () => ctx.goTo('month', month.date));
		const total = [...month.counts.values()].reduce((a, b) => a + b, 0);
		if (total > 0) head.createSpan({ cls: 'yearplan-count', text: String(total) });
		const mini = card.createDiv({ cls: 'yearplan-mini' });
		for (const n of names) mini.createDiv({ cls: 'yearplan-mini-head', text: n });
		for (const day of month.weeks.flat()) {
			const cell = mini.createDiv({ cls: 'yearplan-mini-day' });
			if (!day.inMonth) {
				cell.addClass('is-outside');
				continue;
			}
			const count = month.counts.get(day.date) ?? 0;
			cell.addClass(`yearplan-density-${densityLevel(count)}`);
			cell.setText(String(day.day));
			cell.toggleClass('is-today', day.date === ctx.today);
			const deadline = month.deadlines.has(day.date);
			if (deadline) cell.addClass('has-deadline');
			const label = [`${count} task${count === 1 ? '' : 's'}`];
			if (deadline) label.push('Goal due');
			cell.setAttr('aria-label', `${shortDate(ctx, day.date)}: ${label.join(', ')}`);
			cell.addEventListener('click', () => ctx.goTo('day', day.date));
		}
	}

	const goals = ctx.tree.goals.filter((g) => g.task.dueDate);
	const strip = el.createDiv({ cls: 'yearplan-deadlines' });
	strip.createDiv({ cls: 'yearplan-section-label', text: 'Goal deadlines' });
	if (goals.length === 0) {
		strip.createDiv({ cls: 'yearplan-muted', text: "No Goal has a due date yet. Add 📅 to a Goal in the Yearly note." });
		return;
	}
	const list = strip.createDiv({ cls: 'yearplan-deadline-list' });
	for (const g of goals.sort((a, b) => (a.task.dueDate ?? '').localeCompare(b.task.dueDate ?? ''))) {
		const item = list.createDiv({ cls: 'yearplan-deadline' });
		setIcon(item.createSpan({ cls: 'yearplan-deadline-icon' }), 'target');
		item.createSpan({ text: g.task.description });
		item.createSpan({ cls: 'yearplan-chip yearplan-chip-goal', text: shortDate(ctx, g.task.dueDate as string) });
		item.addEventListener('click', () => void ctx.actions.open(g.task));
	}
}
