// Pure period maths for Periodic notes. No `obsidian` import: moment is passed in.
import type { Moment } from 'moment';

export type MomentFn = typeof import('moment');
export type { Moment };

export type Period = 'day' | 'week' | 'month' | 'quarter' | 'year';

export const PERIODS: readonly Period[] = ['day', 'week', 'month', 'quarter', 'year'];

export const DEFAULT_FORMATS: Record<Period, string> = {
	day: 'YYYY-MM-DD',
	week: 'gggg-[W]ww',
	month: 'YYYY-MM',
	quarter: 'YYYY-[Q]Q',
	year: 'YYYY',
};

/** The Periodic note's name in UI text: "Daily note", "Weekly note", … */
export const PERIOD_NAMES: Record<Period, string> = {
	day: 'Daily',
	week: 'Weekly',
	month: 'Monthly',
	quarter: 'Quarterly',
	year: 'Yearly',
};

/** The periods a note links up to, nearest first. */
const PARENTS: Record<Period, Period[]> = {
	day: ['week', 'month'],
	week: ['month'],
	month: ['quarter'],
	quarter: ['year'],
	year: [],
};

export function parentPeriods(period: Period): Period[] {
	return PARENTS[period];
}

/** First moment of the period that holds `date` (locale week for weeks). */
export function startOfPeriod(date: Moment, period: Period): Moment {
	return date.clone().startOf(period === 'week' ? 'week' : period);
}

export function previousPeriod(date: Moment, period: Period): Moment {
	return startOfPeriod(date, period).subtract(1, period);
}

export function nextPeriod(date: Moment, period: Period): Moment {
	return startOfPeriod(date, period).add(1, period);
}

/** The date to use for the `parent` Periodic note of a note for `date`: a week belongs to the month of its start. */
export function parentDate(date: Moment, period: Period): Moment {
	return startOfPeriod(date, period);
}
