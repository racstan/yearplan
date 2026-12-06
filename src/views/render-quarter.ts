// Quarter mode: three month columns, each with its Milestones (and progress) and its Tasks grouped by week.
import { setIcon } from 'obsidian';
import { quarterModel } from './calendar';
import type { MilestoneNode } from './goal-tree';
import { renderEmpty, renderProgress, renderTaskRow, shortDate } from './render-task';
import type { ViewContext } from './view-context';

export function renderQuarter(el: HTMLElement, ctx: ViewContext): void {
	const months = quarterModel(ctx.m(ctx.date, 'YYYY-MM-DD'), ctx.tasks);
	const milestones: MilestoneNode[] = [...ctx.tree.goals.flatMap((g) => g.milestones), ...ctx.tree.looseMilestones];
	const cols = el.createDiv({ cls: 'yearplan-quarter' });
	for (const month of months) {
		const col = cols.createDiv({ cls: 'yearplan-quarter-col' });
		const title = col.createDiv({ cls: 'yearplan-quarter-title', text: month.name });
		title.setAttr('role', 'button');
		title.addEventListener('click', () => ctx.goTo('month', month.date));
		const monthKey = month.date.slice(0, 7);
		const mine = milestones.filter((m) => (m.task.dueDate ?? m.task.scheduledDate ?? '').startsWith(monthKey));
		if (mine.length) {
			const box = col.createDiv({ cls: 'yearplan-milestones' });
			for (const m of mine) {
				const row = box.createDiv({ cls: 'yearplan-milestone' });
				const line = row.createDiv({ cls: 'yearplan-milestone-line' });
				setIcon(line.createSpan({ cls: 'yearplan-milestone-icon' }), 'flag');
				line.createSpan({ cls: 'yearplan-milestone-text', text: m.task.description });
				line.createSpan({ cls: 'yearplan-count', text: `${m.progress.done}/${m.progress.total}` });
				renderProgress(row, m.progress);
				row.addEventListener('click', () => void ctx.actions.open(m.task));
			}
		}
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
