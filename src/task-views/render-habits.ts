// Thin DOM layer: the Habits view. One card per habit: name, rule, streaks, the last 30 days and a GitHub-style heatmap of
// the last 26 weeks. "Done today" completes the open occurrence the usual way (done copy and next occurrence).
import { setIcon } from 'obsidian';
import { renderEmpty } from '../views/render-task';
import { openTask } from '../views/task-details';
import type { ViewContext } from '../views/view-context';
import { habitsOf, habitStats, heatmapWeeks, HEATMAP_WEEKS, HABIT_RECENT_DAYS, type Habit } from './habits-model';
import { noteName } from './table-model';
import { taskViewDef } from './task-views';

export function renderHabits(body: HTMLElement, ctx: ViewContext): void {
	const habits = habitsOf(ctx.tasks);
	if (habits.length === 0) {
		renderEmpty(body, taskViewDef('habits').icon, taskViewDef('habits').empty);
		return;
	}
	const list = body.createDiv({ cls: 'yearplan-habits' });
	for (const h of habits) renderHabit(list, h, ctx);
}

function stat(parent: HTMLElement, value: string, label: string): void {
	const s = parent.createDiv({ cls: 'yearplan-habit-stat' });
	s.createSpan({ cls: 'yearplan-habit-value', text: value });
	s.createSpan({ cls: 'yearplan-habit-label', text: label });
}

function renderHabit(parent: HTMLElement, h: Habit, ctx: ViewContext): void {
	const stats = habitStats(h, ctx.today);
	const card = parent.createDiv({ cls: 'yearplan-habit' });
	const head = card.createDiv({ cls: 'yearplan-habit-head' });
	const doneToday = h.history.some((t) => t.doneDate === ctx.today);
	const open = h.open;
	const btn = head.createEl('button', {
		cls: 'yearplan-habit-done',
		attr: { 'aria-label': open ? 'Done today' : 'No open occurrence' },
	});
	btn.toggleClass('is-done', doneToday);
	btn.disabled = open === null;
	setIcon(btn.createSpan({ cls: 'yearplan-habit-done-icon' }), doneToday ? 'check-circle-2' : 'circle');
	btn.createSpan({ text: doneToday ? 'Done again' : 'Done today' });
	btn.addEventListener('click', () => {
		if (open) void ctx.actions.complete(open);
	});
	const titles = head.createDiv({ cls: 'yearplan-habit-titles' });
	const name = titles.createSpan({ cls: 'yearplan-habit-name', text: h.name, attr: { role: 'link', tabindex: '0' } });
	const go = (e: MouseEvent | KeyboardEvent) => {
		if (open) openTask(open, ctx, e instanceof MouseEvent ? e : undefined);
	};
	name.addEventListener('click', go);
	name.addEventListener('keydown', (e) => {
		if (e.key === 'Enter') go(e);
	});
	titles.createSpan({ cls: 'yearplan-habit-rule', text: `${h.recurrence} · ${noteName(h.path)}` });

	const nums = card.createDiv({ cls: 'yearplan-habit-stats' });
	stat(nums, String(stats.currentStreak), 'Current streak');
	stat(nums, String(stats.bestStreak), 'Best streak');
	stat(nums, String(stats.recent), `Last ${HABIT_RECENT_DAYS} days`);
	stat(nums, String(stats.total), 'Done in all');

	const scroll = card.createDiv({ cls: 'yearplan-heatmap-scroll' });
	const grid = scroll.createDiv({ cls: 'yearplan-heatmap', attr: { role: 'img', 'aria-label': `Completions over the last ${HEATMAP_WEEKS} weeks` } });
	for (const week of heatmapWeeks(h, ctx.today)) {
		for (const c of week) {
			const cell = grid.createDiv({ cls: `yearplan-heat yearplan-heat-${c.level}`, attr: { title: `${c.date}: ${c.count}` } });
			cell.toggleClass('is-today', c.today);
			cell.toggleClass('is-future', c.future);
		}
	}
	// Show the most recent weeks first on a narrow screen.
	window.requestAnimationFrame(() => (scroll.scrollLeft = scroll.scrollWidth));
}
