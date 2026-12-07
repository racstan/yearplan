// Thin DOM layer: the Events view. Calendar events from today to today + days, grouped by day. It draws what the
// hub has cached; fetching happens only when the view opens or on Refresh (see YearplanView).
import { Modal, type App } from 'obsidian';
import { renderEmpty } from '../views/render-task';
import type { ViewContext } from '../views/view-context';
import type { MomentFn } from '../journal/period';
import type { EventsHub } from './calendar-links';
import { eventTimeLabel, groupEventsByDay, localDay, type CalendarLink } from './events-model';
import type { CalendarEvent } from './ics';

export interface EventsEnv {
	hub: EventsHub;
	/** Days ahead of today. */
	days: number;
	/** Reads the calendars again and redraws. */
	refresh(): void;
	/** Opens Yearplan's settings. */
	openSettings?: () => void;
}

const FALLBACK_COLOUR = 'var(--interactive-accent)';

function dot(parent: HTMLElement, link: CalendarLink | undefined): void {
	const el = parent.createSpan({ cls: 'yearplan-event-dot' });
	el.style.setProperty('--yearplan-event-colour', link?.colour ?? FALLBACK_COLOUR);
}

export function renderEvents(body: HTMLElement, ctx: ViewContext, env: EventsEnv): void {
	const links = env.hub.links;
	if (links.length === 0) {
		const empty = renderEmpty(body, 'calendar-days', 'No calendar is linked');
		empty.createDiv({ cls: 'yearplan-muted', text: 'Add the secret .ics address of a calendar in the Yearplan settings, under Task views.' });
		if (env.openSettings) {
			const btn = empty.createEl('button', { cls: 'yearplan-text-button', text: 'Open settings' });
			btn.addEventListener('click', () => env.openSettings?.());
		}
		return;
	}
	const byId = new Map(links.map((l) => [l.id, l]));
	const snap = env.hub.snapshot();

	const bar = body.createDiv({ cls: 'yearplan-events-bar' });
	const refresh = bar.createEl('button', { cls: 'yearplan-text-button', text: snap.loading ? 'Refreshing…' : 'Refresh' });
	refresh.disabled = snap.loading;
	refresh.addEventListener('click', () => env.refresh());
	for (const link of links) {
		const error = snap.errors.get(link.id);
		if (!error) continue;
		const row = bar.createDiv({ cls: 'yearplan-event-error' });
		dot(row, link);
		row.createSpan({ text: `${link.name}: ${error}` });
	}

	const days = groupEventsByDay(snap.events, ctx.today, env.days);
	if (days.length === 0) {
		if (!snap.loading) renderEmpty(body, 'calendar-days', `No events in the next ${env.days} days`);
		else body.createDiv({ cls: 'yearplan-muted yearplan-events-loading', text: 'Loading events…' });
		return;
	}
	for (const day of days) {
		const sec = body.createDiv({ cls: 'yearplan-tv-group' });
		const head = sec.createDiv({ cls: 'yearplan-tv-head yearplan-events-head' });
		head.createSpan({ cls: 'yearplan-tv-title', text: day.label === 'Today' || day.label === 'Tomorrow' ? day.label : ctx.m(day.date, 'YYYY-MM-DD').format('dddd D MMM') });
		head.createSpan({ cls: 'yearplan-count', text: String(day.events.length) });
		const rows = sec.createDiv({ cls: 'yearplan-tv-rows' });
		for (const e of day.events) renderEventRow(rows, e, day.date, byId.get(e.calendarId), ctx);
	}
}

function renderEventRow(parent: HTMLElement, e: CalendarEvent, day: string, link: CalendarLink | undefined, ctx: ViewContext): void {
	const app = ctx.app;
	const time = (d: Date) => ctx.m(d).format('HH:mm');
	const row = parent.createDiv({ cls: 'yearplan-event', attr: { role: 'button', tabindex: '0' } });
	row.createSpan({ cls: 'yearplan-event-time', text: eventTimeLabel(e, day, time) });
	const main = row.createDiv({ cls: 'yearplan-event-main' });
	main.createDiv({ cls: 'yearplan-event-title', text: e.title });
	if (e.location) main.createDiv({ cls: 'yearplan-event-location yearplan-muted', text: e.location });
	const cal = row.createSpan({ cls: 'yearplan-event-calendar yearplan-muted' });
	dot(cal, link);
	cal.createSpan({ text: link?.name ?? 'Calendar' });
	const open = () => new EventModal(app, e, link, ctx.m).open();
	row.addEventListener('click', open);
	row.addEventListener('keydown', (ev) => {
		if (ev.key === 'Enter' || ev.key === ' ') {
			ev.preventDefault();
			open();
		}
	});
}

/** A small window with an event's details. */
class EventModal extends Modal {
	constructor(
		app: App,
		private readonly event: CalendarEvent,
		private readonly link: CalendarLink | undefined,
		private readonly m: MomentFn,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl, event: e } = this;
		contentEl.addClass('yearplan-event-modal');
		this.setTitle(e.title);
		const start = new Date(e.start);
		const when = contentEl.createDiv({ cls: 'yearplan-event-when' });
		when.createSpan({ text: this.m(start).format('dddd D MMMM') });
		when.createSpan({ text: ` · ${eventTimeLabel(e, localDay(start), (d) => this.m(d).format('HH:mm'))}` });
		const cal = contentEl.createDiv({ cls: 'yearplan-event-calendar yearplan-muted' });
		dot(cal, this.link);
		cal.createSpan({ text: this.link?.name ?? 'Calendar' });
		if (e.location) contentEl.createDiv({ cls: 'yearplan-event-location', text: e.location });
		if (e.link) {
			const p = contentEl.createDiv();
			p.createEl('a', { text: 'Open the meeting link', href: e.link });
		}
		if (e.description) contentEl.createDiv({ cls: 'yearplan-event-description', text: e.description });
		if (e.attendees?.length) contentEl.createDiv({ cls: 'yearplan-muted', text: `With ${e.attendees.join(', ')}` });
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
