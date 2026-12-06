// Adapted from obsidian-periodic-notes (https://github.com/liamcain/obsidian-periodic-notes), MIT License.
// Copyright (c) 2021 Liam Cain
// Pure: renders a Periodic note's template. No `obsidian` import.
import type { Moment, Period } from './period';

export interface TemplateContext {
	period: Period;
	/** Any moment inside the period the note stands for. */
	date: Moment;
	/** The note's name. */
	title: string;
	/** The current moment, for `{{time}}`. */
	now: Moment;
	/** Link targets (no brackets) for `{{up}}`, `{{prev}}`, `{{next}}` and `{{year}}`; missing means empty. */
	links: { up?: string; prev?: string; next?: string; year?: string };
}

const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const DEFAULT_DATE_FORMAT = 'YYYY-MM-DD';
const DEFAULT_TIME_FORMAT = 'HH:mm';

const link = (target: string | undefined): string => (target ? `[[${target}]]` : '');

export function renderTemplate(text: string, ctx: TemplateContext): string {
	return text.replace(/\{\{\s*([a-zA-Z]+)\s*(?::([^}]*?))?\s*\}\}/g, (whole, name: string, fmt: string | undefined) => {
		const key = name.toLowerCase();
		const f = fmt?.trim() ? fmt.trim() : undefined;
		switch (key) {
			case 'date':
				return ctx.date.format(f ?? DEFAULT_DATE_FORMAT);
			case 'title':
				return ctx.title;
			case 'time':
				return ctx.now.format(f ?? DEFAULT_TIME_FORMAT);
			case 'yesterday':
				return ctx.date.clone().subtract(1, 'day').format(f ?? DEFAULT_DATE_FORMAT);
			case 'tomorrow':
				return ctx.date.clone().add(1, 'day').format(f ?? DEFAULT_DATE_FORMAT);
			case 'up':
				return link(ctx.links.up);
			case 'prev':
				return link(ctx.links.prev);
			case 'next':
				return link(ctx.links.next);
			case 'year':
				return link(ctx.links.year);
			default: {
				const i = WEEKDAYS.indexOf(key);
				if (i >= 0) return ctx.date.clone().isoWeekday(i + 1).format(f ?? DEFAULT_DATE_FORMAT);
				return whole;
			}
		}
	});
}

/** The template used when the user has not set one. */
export function defaultTemplate(period: Period): string {
	switch (period) {
		case 'day':
			return '← {{prev}} · ↑ {{up}} · {{next}} →\n\n## Carry-over\n\n```yearplan-carryover\n```\n\n## Journal\n\n';
		case 'year':
			return '← {{prev}} · {{next}} →\n\n## Goals\n\n';
		default:
			return '← {{prev}} · ↑ {{up}} · {{next}} →\n\n';
	}
}
