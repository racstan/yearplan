// Thin DOM layer: the body of a custom period: its Tasks grouped by day, in the same foldable groups as the task views.
import { renderTaskGroups } from '../task-views/render-task-view';
import { periodDayGroups, type PeriodInstance } from './custom-periods';
import type { ViewContext } from './view-context';

export function renderCustomPeriod(body: HTMLElement, ctx: ViewContext, inst: PeriodInstance): void {
	const groups = periodDayGroups(ctx.tasks, inst).map((g) => ({ key: g.date, label: g.date, date: g.date, tasks: g.tasks }));
	renderTaskGroups(body, ctx, `cp:${inst.name}`, groups, 'calendar-range', 'No tasks in this period');
}

/** "5–18 Jan", "28 Dec – 10 Jan" (months and years shown only where they change). */
export function periodRangeLabel(ctx: ViewContext, inst: PeriodInstance): string {
	const a = ctx.m(inst.start, 'YYYY-MM-DD');
	const b = ctx.m(inst.end, 'YYYY-MM-DD');
	if (a.year() !== b.year()) return `${a.format('D MMM YYYY')} – ${b.format('D MMM YYYY')}`;
	if (a.month() !== b.month()) return `${a.format('D MMM')} – ${b.format('D MMM')}`;
	return a.date() === b.date() ? a.format('D MMM') : `${a.format('D')}–${b.format('D MMM')}`;
}
