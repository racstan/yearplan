// Thin DOM layer: the Year heatmap above the month cards: a GitHub-style grid of done Tasks per day.
import { ISO } from './calendar';
import type { ViewContext } from './view-context';
import { yearHeatmap } from './year-heatmap';

export function renderYearHeatmap(el: HTMLElement, ctx: ViewContext): void {
	const year = Number(ctx.date.slice(0, 4));
	const months = Array.from({ length: 12 }, (_, i) => ctx.m({ year, month: i, date: 1 }).format('MMM'));
	const firstDow = ctx.m().startOf('week').day();
	const model = yearHeatmap(ctx.tasks, year, firstDow, months);
	const card = el.createDiv({ cls: 'yearplan-yearheat' });
	const head = card.createDiv({ cls: 'yearplan-yearheat-head' });
	head.createSpan({ cls: 'yearplan-yearheat-title', text: 'Done' });
	head.createSpan({ cls: 'yearplan-muted', text: `${model.total} task${model.total === 1 ? '' : 's'} in ${year}` });
	const scroll = card.createDiv({ cls: 'yearplan-heatmap-scroll' });
	const inner = scroll.createDiv({ cls: 'yearplan-yearheat-inner' });
	inner.style.setProperty('--yearplan-heat-weeks', String(model.weeks.length));
	const labels = inner.createDiv({ cls: 'yearplan-yearheat-months' });
	for (const mo of model.months) {
		const l = labels.createSpan({ text: mo.label });
		l.style.gridColumn = String(mo.week + 1);
	}
	const grid = inner.createDiv({ cls: 'yearplan-yearheat-grid', attr: { role: 'img', 'aria-label': `Tasks done each day of ${year}` } });
	for (const week of model.weeks) {
		for (const c of week) {
			if (!c) {
				grid.createDiv({ cls: 'yearplan-yearheat-cell is-blank' });
				continue;
			}
			const cell = grid.createDiv({ cls: `yearplan-yearheat-cell yearplan-yearheat-${c.level}`, attr: { role: 'button', tabindex: '0' } });
			cell.toggleClass('is-today', c.date === ctx.today);
			const tip = `${c.count} done · ${ctx.m(c.date, ISO).format('ddd D MMM')}`;
			cell.setAttr('title', tip);
			cell.setAttr('aria-label', tip);
			const open = () => ctx.goTo('day', c.date);
			cell.addEventListener('click', open);
			cell.addEventListener('keydown', (e) => {
				if (e.key === 'Enter' || e.key === ' ') {
					e.preventDefault();
					open();
				}
			});
		}
	}
	// Show the current part of the year first on a narrow screen.
	const todayCell = grid.querySelector<HTMLElement>('.is-today');
	window.requestAnimationFrame(() => {
		if (todayCell) scroll.scrollLeft = Math.max(0, todayCell.offsetLeft - scroll.clientWidth / 2);
	});
}
