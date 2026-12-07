import { describe, expect, it } from 'vitest';
import { parseNaturalDates } from '../src/tasks/natural-dates';

// Wednesday 2026-12-09, noon local time.
const REF = new Date(2026, 11, 9, 12, 0);

describe('parseNaturalDates', () => {
	it('leaves text without a date alone', () => {
		expect(parseNaturalDates('Buy milk', REF)).toEqual({ text: 'Buy milk' });
	});
	it('reads tomorrow as Scheduled and removes the phrase', () => {
		expect(parseNaturalDates('Call Ann tomorrow', REF)).toEqual({ text: 'Call Ann', scheduled: '2026-12-10' });
	});
	it('reads "in 3 days"', () => {
		expect(parseNaturalDates('Send report in 3 days', REF)).toEqual({ text: 'Send report', scheduled: '2026-12-12' });
	});
	it('reads "next fri"', () => {
		expect(parseNaturalDates('Review next fri', REF).scheduled).toBe('2026-12-18');
	});
	it('reads "on 12 jan" as the next 12 January, dropping "on"', () => {
		expect(parseNaturalDates('Dentist on 12 jan', REF)).toEqual({ text: 'Dentist', scheduled: '2027-01-12' });
	});
	it('sets Due after "due" and "by"', () => {
		expect(parseNaturalDates('Tax return due friday', REF)).toEqual({ text: 'Tax return', due: '2026-12-11' });
		expect(parseNaturalDates('Tax return by 20 dec', REF)).toEqual({ text: 'Tax return', due: '2026-12-20' });
	});
	it('can set both', () => {
		const r = parseNaturalDates('Write essay tomorrow due friday', REF);
		expect(r).toEqual({ text: 'Write essay', scheduled: '2026-12-10', due: '2026-12-11' });
	});
	it('keeps times out: date only', () => {
		expect(parseNaturalDates('Lunch tomorrow at 1pm', REF).scheduled).toBe('2026-12-10');
	});
});
