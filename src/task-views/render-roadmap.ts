// Thin DOM layer: the Roadmap view, open Tasks as bars on a timeline (frappe-gantt, MIT, Frappe Technologies). Dragging
// a bar or one of its ends rewrites the Task's dates; clicking a bar opens the Task. Rows are grouped by note or tag.
import Gantt, { type GanttTask } from 'frappe-gantt';
import { renderEmpty } from '../views/render-task';
import { openTask } from '../views/task-details';
import { stripTimeRange } from '../views/time-block';
import type { ViewContext } from '../views/view-context';
import { ROADMAP_SCALES, roadmapOrder, roadmapRows, type RoadmapBar, type RoadmapGroup } from './roadmap-model';
import { taskViewDef } from './task-views';

const GROUP_NAMES: Record<RoadmapGroup, string> = { note: 'Note', tag: 'Tag' };
/** Bar colours are CSS classes `yearplan-rg-0`…; groups past the last colour repeat. */
const COLOURS = 8;

/** The scroll position of the last chart, kept across the redraw a date change causes. */
let kept: { scale: string; left: number } | null = null;

/** 'YYYY-MM-DD' of a local Date. */
function isoOf(d: Date): string {
	const p = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function renderRoadmap(body: HTMLElement, ctx: ViewContext): void {
	const wrap = body.createDiv({ cls: 'yearplan-roadmap' });
	const scale = ctx.view.roadmapScale;
	const by = ctx.view.roadmapBy;
	const bar = wrap.createDiv({ cls: 'yearplan-roadmap-bar' });

	const segment = <T extends string>(label: string, values: readonly T[], names: (v: T) => string, current: T, set: (v: T) => void) => {
		bar.createSpan({ cls: 'yearplan-board-label', text: label });
		const seg = bar.createDiv({ cls: 'yearplan-segment', attr: { role: 'group' } });
		for (const v of values) {
			const b = seg.createEl('button', { cls: 'yearplan-segment-button', text: names(v), attr: { 'aria-pressed': String(v === current) } });
			b.toggleClass('is-active', v === current);
			b.addEventListener('click', () => {
				if (v !== current) set(v);
			});
		}
	};
	segment('Zoom', ROADMAP_SCALES, (v) => v, scale, (v) => ctx.patchView({ roadmapScale: v }));
	segment('Group by', ['note', 'tag'] as const, (v) => GROUP_NAMES[v], by, (v) => ctx.patchView({ roadmapBy: v }));

	const rows = roadmapRows(ctx.tasks, by);
	const bars = roadmapOrder(rows);
	if (bars.length === 0) {
		renderEmpty(wrap, taskViewDef('roadmap').icon, taskViewDef('roadmap').empty);
		return;
	}

	const legend = wrap.createDiv({ cls: 'yearplan-roadmap-legend' });
	const colourOf = new Map<RoadmapBar, number>();
	rows.forEach((g, i) => {
		const item = legend.createSpan({ cls: 'yearplan-roadmap-key' });
		item.createSpan({ cls: `yearplan-roadmap-swatch yearplan-rg-${i % COLOURS}` });
		item.createSpan({ text: `${g.label} · ${g.bars.length}` });
		for (const b of g.bars) colourOf.set(b, i % COLOURS);
	});

	const tasks: GanttTask[] = bars.map((b, i) => ({
		id: `t${i}`,
		name: stripTimeRange(b.task.description) || b.task.description,
		start: b.start,
		end: b.end,
		progress: 0,
		custom_class: `yearplan-rg-${colourOf.get(b) ?? 0}`,
	}));
	const barOf = (g: GanttTask): RoadmapBar | undefined => bars[Number(g.id.slice(1))];

	const chart = wrap.createDiv({ cls: 'yearplan-roadmap-chart' });
	const host = chart.createDiv();
	let changedAt = 0;
	const gantt = new Gantt(host, tasks, {
		view_mode: scale,
		view_mode_select: false,
		today_button: false,
		popup: false,
		readonly_progress: true,
		infinite_padding: false,
		bar_height: 24,
		padding: 14,
		on_click: (g) => {
			// A drag ends with a click on the bar; only a plain click opens the Task.
			const b = barOf(g);
			if (b && Date.now() - changedAt > 600) openTask(b.task, ctx);
		},
		on_date_change: (g, start, end) => {
			const b = barOf(g);
			if (!b) return;
			changedAt = Date.now();
			const s = isoOf(start);
			const e = isoOf(end);
			if (s === b.start && e === b.end) return;
			kept = { scale, left: gantt.$container.scrollLeft };
			void ctx.actions.setBarDates(b.task, s, e);
		},
	});
	const today = bar.createEl('button', { cls: 'yearplan-segment-button yearplan-roadmap-today', text: 'Today' });
	today.addEventListener('click', () => gantt.scroll_current());
	if (kept && kept.scale === scale) gantt.$container.scrollLeft = kept.left;
	kept = null;
}
