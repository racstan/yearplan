// Quarter mode: three month columns, each with its Tasks grouped by week.
import { quarterModel } from './calendar';
import { renderEmpty, renderTaskRow, shortDate } from './render-task';
import type { ViewContext } from './view-context';

export function renderQuarter(el: HTMLElement, ctx: ViewContext): void {
	const months = quarterModel(ctx.m(ctx.date, 'YYYY-MM-DD'), ctx.tasks);
	const cols = el.createDiv({ cls: 'yearplan-quarter' });
	for (const month of months) {
		const col = cols.createDiv({ cls: 'yearplan-quarter-col' });
		const title = col.createDiv({ cls: 'yearplan-quarter-title', text: month.name });
		title.setAttr('role', 'button');
		title.addEventListener('click', () => ctx.goTo('month', month.date));
		if (month.weeks.length === 0) {
			renderEmpty(col, 'calendar', 'Nothing planned this month');
			continue;
		}
		for (const week of month.weeks) {
			col.createDiv({ cls: 'yearplan-section-label', text: `Week of ${shortDate(ctx, week.start)}` });
			for (const task of week.tasks) renderTaskRow(col, task, ctx);
		}
	}
}
