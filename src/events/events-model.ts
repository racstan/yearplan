// Pure: calendar links and the Events view's grouping and sorting. No obsidian import. Written for Yearplan.
// Days are local 'YYYY-MM-DD' strings.
import type { CalendarEvent } from './ics';

/** A calendar the user added. Kept on the device, never in synced settings: the address is secret. */
export interface CalendarLink {
	id: string;
	name: string;
	url: string;
	/** Any CSS colour, normally an Obsidian variable such as `var(--color-blue)`. */
	colour?: string;
}

/** Colours given to new links in turn. */
export const LINK_COLOURS = ['var(--color-blue)', 'var(--color-green)', 'var(--color-orange)', 'var(--color-purple)', 'var(--color-red)', 'var(--color-cyan)', 'var(--color-pink)', 'var(--color-yellow)'];

export const MAX_LINKS = 20;

/** A pasted address as a plain https/http URL (webcal:// becomes https://). Throws a readable message otherwise. */
export function normalizeLinkUrl(raw: string): string {
	const text = raw.trim().replace(/^webcals?:\/\//i, 'https://');
	let url: URL;
	try {
		url = new URL(text);
	} catch {
		throw new Error('Paste the full calendar address, starting with https:// or webcal://.');
	}
	if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Calendar addresses start with https:// or webcal://.');
	return url.toString();
}

/** Stored links cleaned up: entries without an id and address are dropped, a missing name becomes "Calendar". */
export function parseStoredLinks(stored: unknown): CalendarLink[] {
	if (!Array.isArray(stored)) return [];
	const out: CalendarLink[] = [];
	for (const raw of stored as Array<Partial<CalendarLink> | null>) {
		if (!raw || typeof raw.id !== 'string' || typeof raw.url !== 'string') continue;
		const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Calendar';
		out.push({ id: raw.id, name, url: raw.url, ...(typeof raw.colour === 'string' && raw.colour ? { colour: raw.colour } : {}) });
	}
	return out.slice(0, MAX_LINKS);
}

/** The next unused colour for a new link. */
export function nextColour(links: readonly CalendarLink[]): string {
	return LINK_COLOURS[links.length % LINK_COLOURS.length];
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Local 'YYYY-MM-DD' of a Date. */
export function localDay(d: Date): string {
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local midnight of 'YYYY-MM-DD'. */
export function dayStart(day: string): Date {
	const [y, m, d] = day.split('-').map(Number);
	return new Date(y, m - 1, d);
}

/** `day` moved by `n` days. */
export function addDaysTo(day: string, n: number): string {
	const d = dayStart(day);
	d.setDate(d.getDate() + n);
	return localDay(d);
}

/** The time range to read: local midnight today to local midnight after today + `days`. */
export function eventRange(today: string, days: number): { from: Date; to: Date } {
	return { from: dayStart(today), to: dayStart(addDaysTo(today, days + 1)) };
}

/** Every day an event covers; an event ending exactly at midnight does not cover that day. */
function coveredDays(e: CalendarEvent): string[] {
	const start = new Date(e.start);
	const end = new Date(e.end);
	const first = localDay(start);
	let last = localDay(end > start ? new Date(end.getTime() - 1) : start);
	if (last < first) last = first;
	const days: string[] = [];
	for (let d = first, guard = 0; d <= last && guard < 400; d = addDaysTo(d, 1), guard++) days.push(d);
	return days;
}

export interface EventDay {
	/** 'YYYY-MM-DD'. */
	date: string;
	label: string;
	events: CalendarEvent[];
}

/** All-day first, then by start, then by title. */
export function compareEvents(a: CalendarEvent, b: CalendarEvent): number {
	if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
	return a.start.localeCompare(b.start) || a.title.localeCompare(b.title);
}

const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'short' });

/** "Today", "Tomorrow", else weekday and date. */
export function dayLabel(date: string, today: string): string {
	if (date === today) return 'Today';
	if (date === addDaysTo(today, 1)) return 'Tomorrow';
	return WEEKDAY.format(dayStart(date));
}

/** Events grouped by day from `today` to today + `days` (a multi-day event is listed on each day); empty days left out. */
export function groupEventsByDay(events: readonly CalendarEvent[], today: string, days: number): EventDay[] {
	const last = addDaysTo(today, days);
	const map = new Map<string, CalendarEvent[]>();
	for (const e of events) {
		for (const d of coveredDays(e)) {
			if (d < today || d > last) continue;
			const list = map.get(d);
			if (list) list.push(e);
			else map.set(d, [e]);
		}
	}
	return [...map.keys()]
		.sort()
		.map((date) => ({ date, label: dayLabel(date, today), events: (map.get(date) ?? []).sort(compareEvents) }));
}

/** Number of events on `day` (the rail count uses today). */
export function eventsOnDay(events: readonly CalendarEvent[], day: string): number {
	return events.filter((e) => coveredDays(e).includes(day)).length;
}

const TIME = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

/** "All day", "09:00–10:30", "From 22:00" (runs past this day) or "Until 11:00" (started before this day). */
export function eventTimeLabel(e: CalendarEvent, day: string, fmt: (d: Date) => string = (d) => TIME.format(d)): string {
	if (e.allDay) return 'All day';
	const start = new Date(e.start);
	const end = new Date(e.end);
	const startsBefore = localDay(start) < day;
	const endsAfter = end > start && localDay(new Date(end.getTime() - 1)) > day;
	if (startsBefore && endsAfter) return 'All day';
	if (startsBefore) return `Until ${fmt(end)}`;
	if (endsAfter) return `From ${fmt(start)}`;
	return end > start ? `${fmt(start)}–${fmt(end)}` : fmt(start);
}
