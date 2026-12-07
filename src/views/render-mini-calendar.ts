// Thin DOM layer: the sidebar mini calendar. ‹ › step the month; a day opens Day mode, a week number Week mode.
import { setIcon } from 'obsidian';
import { ISO, weekdayNames } from './calendar';
import { dotCount, miniMonth, shiftMonth } from './mini-calendar';
import type { ViewContext } from './view-context';

export function renderMiniCalendar(el: HTMLElement, ctx: ViewContext): void {
	// Follows the date shown until the arrows move it; going to another day or period follows again.
	const month = ctx.m(ctx.view.miniMonth || ctx.date, ISO);
	const wrap = el.createDiv({ cls: 'yearplan-minical' });
	const head = wrap.createDiv({ cls: 'yearplan-minical-head' });
	const step = (delta: number, label: string, icon: string) => {
		const b = head.createDiv({ cls: 'clickable-icon yearplan-icon-button', attr: { 'aria-label': label, role: 'button', tabindex: '0' } });
		setIcon(b, icon);
		const go = () => ctx.patchView({ miniMonth: shiftMonth(month, delta) });
		b.addEventListener('click', go);
		b.addEventListener('keydown', (e) => {
			if (e.key === 'Enter' || e.key === ' ') {
				e.preventDefault();
				go();
			}
		});
		return b;
	};
	step(-1, 'Previous month', 'chevron-left');
	const title = head.createDiv({ cls: 'yearplan-minical-title', text: month.format('MMMM YYYY'), attr: { role: 'button', tabindex: '0', 'aria-label': 'Show the month of the date shown' } });
	title.addEventListener('click', () => ctx.patchView({ miniMonth: '' }));
	step(1, 'Next month', 'chevron-right');

	const grid = wrap.createDiv({ cls: 'yearplan-minical-grid' });
	grid.createDiv({ cls: 'yearplan-minical-head-cell yearplan-minical-wk', text: 'W' });
	for (const n of weekdayNames(ctx.m)) grid.createDiv({ cls: 'yearplan-minical-head-cell', text: n.slice(0, 2) });
	for (const week of miniMonth(month, ctx.tasks, ctx.today, ctx.date)) {
		const wk = grid.createDiv({ cls: 'yearplan-minical-wk', text: String(week.number), attr: { role: 'button', tabindex: '0', 'aria-label': `Week ${week.number}` } });
		wk.addEventListener('click', () => ctx.goTo('week', week.start));
		for (const day of week.days) {
			const cell = grid.createDiv({ cls: 'yearplan-minical-day', attr: { role: 'button', tabindex: '0' } });
			cell.toggleClass('is-outside', !day.inMonth);
			cell.toggleClass('is-today', day.isToday);
			cell.toggleClass('is-selected', day.isSelected);
			cell.createSpan({ text: String(day.day) });
			const dots = cell.createDiv({ cls: 'yearplan-minical-dots' });
			for (let i = 0; i < dotCount(day.count); i++) dots.createSpan({ cls: 'yearplan-minical-dot' });
			dots.toggleClass('is-overdue', day.overdue);
			cell.setAttr('aria-label', `${ctx.m(day.date, ISO).format('ddd D MMM')}: ${day.count} open task${day.count === 1 ? '' : 's'}`);
			const open = () => ctx.goTo('day', day.date);
			cell.addEventListener('click', open);
			cell.addEventListener('keydown', (e) => {
				if (e.key === 'Enter' || e.key === ' ') {
					e.preventDefault();
					open();
				}
			});
		}
	}
}
