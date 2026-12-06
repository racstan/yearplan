// Adapted from obsidian-day-planner (https://github.com/ivan-lednev/obsidian-day-planner), MIT License.
// Copyright (c) 2020 James Lynch
// Pure Time block maths: the `HH:mm - HH:mm` range at the start of a Task's text, minutes <-> timeline pixels,
// snapping, and side-by-side placing of overlapping blocks. No `obsidian` import.

export interface TimeRange {
	/** Minutes since midnight. */
	start: number;
	/** Minutes since midnight; may pass 24:00 only by clamping to 1440. */
	end: number;
}

export interface ParsedTimeBlock extends TimeRange {
	/** The description without the time range. */
	title: string;
	/** True when the line had a start only and the end came from the Effort estimate or the default. */
	endGuessed: boolean;
}

export const DAY_MINUTES = 24 * 60;
export const DEFAULT_BLOCK_MINUTES = 30;

const hours12h = '[0-1]?\\d';
const hours24h = '[0-2]?\\d';
const minutes = '[0-5]\\d';
const ampm = '\\s?[apAP][mM](?!\\w)';
const time12h = `(?:${hours12h})(?:[:.]?(?:${minutes}))?(?:${ampm})`;
const time24h = `(?:${hours24h})(?:[:.](?:${minutes}))`;
const time = `(?:${time12h}|${time24h})`;
const timeRangeAtStart = new RegExp(`^\\s*(?<start>${time})(?:\\s?[-–]\\s?(?<end>${time}))?(?=\\s|$)\\s*`);
const timeParts = new RegExp(`^(?:(?<h12>${hours12h})(?:[:.]?(?<m12>${minutes}))?(?<ampm>${ampm})|(?<h24>${hours24h})[:.](?<m24>${minutes}))$`);

/** '9:30', '09.30', '9am', '9:30 PM' → minutes since midnight, or null. */
export function parseTimeOfDay(text: string): number | null {
	const g = timeParts.exec(text.trim())?.groups;
	if (!g) return null;
	let h = Number.parseInt(g.h12 ?? g.h24 ?? '', 10);
	const m = Number.parseInt(g.m12 ?? g.m24 ?? '0', 10);
	const suffix = g.ampm?.trim().toLowerCase();
	if (suffix === 'pm' && h < 12) h += 12;
	else if (suffix === 'am' && h === 12) h = 0;
	if (h > 24 || (h === 24 && m > 0)) return null;
	return h * 60 + m;
}

/** Reads a Time block from a Task description; `estimateMinutes` gives the end when only a start is written. */
export function parseTimeBlock(description: string, estimateMinutes: number | null = null): ParsedTimeBlock | null {
	const match = timeRangeAtStart.exec(description);
	if (!match?.groups) return null;
	const start = parseTimeOfDay(match.groups.start);
	if (start === null) return null;
	const title = description.slice(match[0].length).trim();
	if (match.groups.end) {
		const end = parseTimeOfDay(match.groups.end);
		if (end === null) return null;
		return { start, end: end > start ? end : Math.min(DAY_MINUTES, end + DAY_MINUTES), title, endGuessed: false };
	}
	const length = estimateMinutes && estimateMinutes > 0 ? estimateMinutes : DEFAULT_BLOCK_MINUTES;
	return { start, end: Math.min(DAY_MINUTES, start + length), title, endGuessed: true };
}

/** The description without any leading time range. */
export function stripTimeRange(description: string): string {
	return description.replace(timeRangeAtStart, '').trim();
}

/** 570 → '09:30'. */
export function formatTimeOfDay(minutesSinceMidnight: number): string {
	const total = Math.max(0, Math.min(DAY_MINUTES, Math.round(minutesSinceMidnight)));
	const h = Math.floor(total / 60);
	const m = total % 60;
	return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTimeRange(range: TimeRange): string {
	return `${formatTimeOfDay(range.start)} - ${formatTimeOfDay(range.end)}`;
}

/** Replaces the time range at the start of a description, or puts one there. */
export function setTimeRange(description: string, range: TimeRange): string {
	const rest = stripTimeRange(description);
	return rest ? `${formatTimeRange(range)} ${rest}` : formatTimeRange(range);
}

/** Rounds to the nearest `step` minutes. */
export function snapMinutes(value: number, step = 15): number {
	return Math.round(value / step) * step;
}

export interface TimelineScale {
	/** Pixels per hour. */
	hourHeight: number;
	/** First hour shown at the top of the timeline. */
	startHour: number;
}

export function minutesToOffset(value: number, scale: TimelineScale): number {
	return ((value - scale.startHour * 60) * scale.hourHeight) / 60;
}

export function offsetToMinutes(offset: number, scale: TimelineScale): number {
	return (offset * 60) / scale.hourHeight + scale.startHour * 60;
}

/** A block moved by `deltaMinutes`, snapped and kept inside the day, its length unchanged. */
export function moveRange(range: TimeRange, deltaMinutes: number, step = 15): TimeRange {
	const length = range.end - range.start;
	const start = Math.max(0, Math.min(DAY_MINUTES - length, snapMinutes(range.start + deltaMinutes, step)));
	return { start, end: start + length };
}

/** A block whose end moved by `deltaMinutes`, snapped, at least one step long. */
export function resizeRange(range: TimeRange, deltaMinutes: number, step = 15): TimeRange {
	const end = Math.max(range.start + step, Math.min(DAY_MINUTES, snapMinutes(range.end + deltaMinutes, step)));
	return { start: range.start, end };
}

export interface Placing {
	/** Left edge, percent of the column width. */
	offsetPercent: number;
	/** Width, percent of the column width. */
	spanPercent: number;
}

interface Fraction {
	n: number;
	d: number;
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
const frac = (n: number, d: number): Fraction => {
	const g = gcd(Math.abs(n), Math.abs(d)) || 1;
	return { n: n / g, d: d / g };
};
const add = (a: Fraction, b: Fraction) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a: Fraction, b: Fraction) => frac(a.n * b.d - b.n * a.d, a.d * b.d);

interface Overlap {
	start: number;
	span: number;
	columns: number;
}

const overlaps = (a: TimeRange, b: TimeRange) => {
	const [early, late] = a.start < b.start ? [a, b] : [b, a];
	return early.end > late.start;
};

/**
 * Places overlapping blocks side by side, Day Planner's way: each block, with the blocks that overlap it and
 * each other, shares the width left over by blocks placed earlier.
 */
export function placeBlocks<T extends TimeRange & { id: string }>(blocks: T[]): Map<string, Placing> {
	const lookup = new Map<string, Overlap>();
	for (const item of blocks) {
		const group = blocks
			.reduce<T[]>(
				(result, current) => {
					if (current !== item && result.every((other) => overlaps(other, current))) result.push(current);
					return result;
				},
				[item],
			)
			.sort((a, b) => a.start - b.start);
		const toPlace = group.filter((b) => !lookup.has(b.id));
		if (toPlace.length === 0) continue;
		const placed = group.filter((b) => lookup.has(b.id));
		const used = placed.reduce((sum, b) => {
			const o = lookup.get(b.id) as Overlap;
			return add(sum, frac(o.span, o.columns));
		}, frac(0, 1));
		const rest = sub(frac(1, 1), used);
		if (rest.n <= 0) {
			for (const b of toPlace) lookup.set(b.id, { start: 0, span: 1, columns: 1 });
			continue;
		}
		const each = frac(rest.n, rest.d * toPlace.length);
		const columns = each.d;
		const inherentSpan = each.n;
		const slots: boolean[] = new Array<boolean>(columns).fill(false);
		for (const b of placed) {
			const o = lookup.get(b.id) as Overlap;
			const scale = columns / o.columns;
			slots.fill(true, scale * o.start, scale * (o.start + o.span));
		}
		for (const b of toPlace) {
			const free = slots.findIndex((s) => !s);
			if (free === -1) {
				lookup.set(b.id, { start: 0, span: 1, columns });
				continue;
			}
			const nextTaken = slots.findIndex((s, i) => i > free && s);
			const span = nextTaken === -1 ? inherentSpan : Math.min(inherentSpan, nextTaken - free);
			slots.fill(true, free, free + span);
			lookup.set(b.id, { start: free, span, columns });
		}
	}
	const result = new Map<string, Placing>();
	for (const b of blocks) {
		const o = lookup.get(b.id);
		result.set(b.id, o ? { offsetPercent: (100 / o.columns) * o.start, spanPercent: (o.span / o.columns) * 100 } : { offsetPercent: 0, spanPercent: 100 });
	}
	return result;
}
