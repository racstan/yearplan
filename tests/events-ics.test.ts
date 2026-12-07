import { describe, expect, it } from 'vitest';
import { parseIcs } from '../src/events/ics';

const wrap = (body: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//test//EN\r\n${body}END:VCALENDAR\r\n`;
const from = new Date(Date.UTC(2026, 11, 1));
const to = new Date(Date.UTC(2026, 11, 31));

describe('parseIcs', () => {
	it('reads a single timed event with its details', () => {
		const ics = wrap(
			'BEGIN:VEVENT\r\nUID:a1\r\nDTSTART:20261210T090000Z\r\nDTEND:20261210T100000Z\r\nSUMMARY:Standup\r\nLOCATION:Room 4\r\nDESCRIPTION:Join https://meet.google.com/abc-defg-hij today\r\nEND:VEVENT\r\n',
		);
		const [e] = parseIcs(ics, 'cal', from, to);
		expect(e).toMatchObject({ id: 'a1', calendarId: 'cal', title: 'Standup', allDay: false, location: 'Room 4', link: 'https://meet.google.com/abc-defg-hij' });
		expect(e.start).toBe('2026-12-10T09:00:00.000Z');
		expect(e.end).toBe('2026-12-10T10:00:00.000Z');
	});

	it('reads an all-day event at local midnight, end exclusive', () => {
		const ics = wrap('BEGIN:VEVENT\r\nUID:d1\r\nDTSTART;VALUE=DATE:20261215\r\nDTEND;VALUE=DATE:20261216\r\nSUMMARY:Holiday\r\nEND:VEVENT\r\n');
		const [e] = parseIcs(ics, 'cal', from, to);
		expect(e.allDay).toBe(true);
		expect(e.start).toBe(new Date(2026, 11, 15).toISOString());
		expect(e.end).toBe(new Date(2026, 11, 16).toISOString());
	});

	it('expands a repeating event inside the range and skips an excluded date', () => {
		const ics = wrap(
			'BEGIN:VEVENT\r\nUID:r1\r\nDTSTART:20261201T080000Z\r\nDTEND:20261201T083000Z\r\nRRULE:FREQ=DAILY;COUNT=10\r\nEXDATE:20261203T080000Z\r\nSUMMARY:Daily\r\nEND:VEVENT\r\n',
		);
		const events = parseIcs(ics, 'cal', new Date(Date.UTC(2026, 11, 2)), new Date(Date.UTC(2026, 11, 6)));
		expect(events.map((e) => e.start.slice(0, 10))).toEqual(['2026-12-02', '2026-12-04', '2026-12-05']);
		expect(new Set(events.map((e) => e.id)).size).toBe(3);
	});

	it('applies a changed occurrence of a repeating event', () => {
		const ics = wrap(
			'BEGIN:VEVENT\r\nUID:r2\r\nDTSTART:20261201T080000Z\r\nDTEND:20261201T090000Z\r\nRRULE:FREQ=DAILY;COUNT=3\r\nSUMMARY:Sync\r\nEND:VEVENT\r\n' +
				'BEGIN:VEVENT\r\nUID:r2\r\nRECURRENCE-ID:20261202T080000Z\r\nDTSTART:20261202T120000Z\r\nDTEND:20261202T130000Z\r\nSUMMARY:Sync (moved)\r\nEND:VEVENT\r\n',
		);
		const events = parseIcs(ics, 'cal', from, to);
		expect(events.map((e) => e.title)).toEqual(['Sync', 'Sync (moved)', 'Sync']);
		expect(events[1].start).toBe('2026-12-02T12:00:00.000Z');
	});

	it('converts a time zone from its VTIMEZONE', () => {
		const ics = wrap(
			'BEGIN:VTIMEZONE\r\nTZID:Test/Plus3\r\nBEGIN:STANDARD\r\nDTSTART:19700101T000000\r\nTZOFFSETFROM:+0300\r\nTZOFFSETTO:+0300\r\nTZNAME:P3\r\nEND:STANDARD\r\nEND:VTIMEZONE\r\n' +
				'BEGIN:VEVENT\r\nUID:z1\r\nDTSTART;TZID=Test/Plus3:20261210T120000\r\nDTEND;TZID=Test/Plus3:20261210T130000\r\nSUMMARY:Zoned\r\nEND:VEVENT\r\n',
		);
		const [e] = parseIcs(ics, 'cal', from, to);
		expect(e.start).toBe('2026-12-10T09:00:00.000Z');
	});

	it('leaves out events outside the range and cancelled events', () => {
		const ics = wrap(
			'BEGIN:VEVENT\r\nUID:o1\r\nDTSTART:20270101T090000Z\r\nDTEND:20270101T100000Z\r\nSUMMARY:Later\r\nEND:VEVENT\r\n' +
				'BEGIN:VEVENT\r\nUID:c1\r\nDTSTART:20261210T090000Z\r\nDTEND:20261210T100000Z\r\nSTATUS:CANCELLED\r\nSUMMARY:Gone\r\nEND:VEVENT\r\n',
		);
		expect(parseIcs(ics, 'cal', from, to)).toEqual([]);
	});

	it('throws a readable message when the text is not a calendar', () => {
		expect(() => parseIcs('<html>login</html>', 'cal', from, to)).toThrow(/\(\.ics\)/);
	});
});
