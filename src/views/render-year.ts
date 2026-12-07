// Year mode: 12 month cards with a Task-density heat map.
import { densityLevel, weekdayNames, yearModel } from './calendar';
import { renderYearHeatmap } from './render-year-heatmap';
import { shortDate } from './render-task';
import type { ViewContext } from './view-context';

export function renderYear(el: HTMLElement, ctx: ViewContext): void {
	const year = Number(ctx.date.slice(0, 4));
	const months = yearModel(ctx.m, year, ctx.tasks);
	const names = weekdayNames(ctx.m).map((n) => n.slice(0, 1));
	if (ctx.yearHeatmap) renderYearHeatmap(el, ctx);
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
			cell.setAttr('aria-label', `${shortDate(ctx, day.date)}: ${count} task${count === 1 ? '' : 's'}`);
			cell.addEventListener('click', () => ctx.goTo('day', day.date));
		}
	}

}
