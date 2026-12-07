import { describe, expect, it } from 'vitest';
import { dayLabel, eventRange, eventsOnDay, eventTimeLabel, groupEventsByDay, localDay, normalizeLinkUrl, parseStoredLinks } from '../src/events/events-model';
import type { CalendarEvent } from '../src/events/ics';

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
const ev = (title: string, start: string, end: string, allDay = false): CalendarEvent => ({ id: title, calendarId: 'c', title, start, end, allDay });
const today = '2026-12-07';
const fmt = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

describe('events model', () => {
	it('groups by day with Today and Tomorrow labels, all-day first, then by time', () => {
		const days = groupEventsByDay(
			[
				ev('Lunch', at(2026, 12, 7, 12), at(2026, 12, 7, 13)),
				ev('Standup', at(2026, 12, 7, 9), at(2026, 12, 7, 9, 15)),
				ev('Birthday', at(2026, 12, 7), at(2026, 12, 8), true),
				ev('Dentist', at(2026, 12, 8, 15), at(2026, 12, 8, 16)),
				ev('Trip', at(2026, 12, 10, 8), at(2026, 12, 10, 9)),
			],
			today,
			14,
		);
		expect(days.map((d) => d.date)).toEqual(['2026-12-07', '2026-12-08', '2026-12-10']);
		expect([days[0].label, days[1].label]).toEqual(['Today', 'Tomorrow']);
		expect(days[2].label).not.toBe('Today');
		expect(days[0].events.map((e) => e.title)).toEqual(['Birthday', 'Standup', 'Lunch']);
	});

	it('keeps only days from today to today + days', () => {
		const days = groupEventsByDay([ev('Past', at(2026, 12, 6, 9), at(2026, 12, 6, 10)), ev('Edge', at(2026, 12, 21, 9), at(2026, 12, 21, 10)), ev('Far', at(2026, 12, 22, 9), at(2026, 12, 22, 10))], today, 14);
		expect(days.map((d) => d.date)).toEqual(['2026-12-21']);
	});

	it('lists a multi-day all-day event on each day, not on the exclusive end day', () => {
		const trip = ev('Trip', at(2026, 12, 8), at(2026, 12, 11), true);
		expect(groupEventsByDay([trip], today, 14).map((d) => d.date)).toEqual(['2026-12-08', '2026-12-09', '2026-12-10']);
	});

	it('does not put an event ending at midnight on the next day', () => {
		const late = ev('Late', at(2026, 12, 7, 22), at(2026, 12, 8));
		expect(eventsOnDay([late], '2026-12-07')).toBe(1);
		expect(eventsOnDay([late], '2026-12-08')).toBe(0);
	});

	it('words the time of an event', () => {
		expect(eventTimeLabel(ev('a', at(2026, 12, 7), at(2026, 12, 8), true), today, fmt)).toBe('All day');
		expect(eventTimeLabel(ev('a', at(2026, 12, 7, 9), at(2026, 12, 7, 10, 30)), today, fmt)).toBe('09:00–10:30');
		expect(eventTimeLabel(ev('a', at(2026, 12, 7, 22), at(2026, 12, 8, 1)), '2026-12-07', fmt)).toBe('From 22:00');
		expect(eventTimeLabel(ev('a', at(2026, 12, 7, 22), at(2026, 12, 8, 1)), '2026-12-08', fmt)).toBe('Until 01:00');
	});

	it('labels days and builds the range', () => {
		expect(dayLabel('2026-12-07', today)).toBe('Today');
		expect(dayLabel('2026-12-08', today)).toBe('Tomorrow');
		const { from, to } = eventRange(today, 14);
		expect(localDay(from)).toBe('2026-12-07');
		expect(localDay(to)).toBe('2026-12-22');
	});

	it('normalises link addresses', () => {
		expect(normalizeLinkUrl(' webcal://example.com/a.ics ')).toBe('https://example.com/a.ics');
		expect(() => normalizeLinkUrl('nope')).toThrow();
		expect(() => normalizeLinkUrl('ftp://example.com/a.ics')).toThrow();
	});

	it('cleans stored links', () => {
		expect(parseStoredLinks(null)).toEqual([]);
		expect(parseStoredLinks([{ id: 'a', url: 'https://x/a.ics' }, { id: 1 }, null, { id: 'b', url: 'u', name: ' Work ', colour: 'red' }])).toEqual([
			{ id: 'a', url: 'https://x/a.ics', name: 'Calendar' },
			{ id: 'b', url: 'u', name: 'Work', colour: 'red' },
		]);
	});
});
