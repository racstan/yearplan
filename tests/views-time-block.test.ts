import { describe, expect, it } from 'vitest';
import {
	formatTimeRange,
	minutesToOffset,
	moveRange,
	offsetToMinutes,
	parseTimeBlock,
	parseTimeOfDay,
	placeBlocks,
	resizeRange,
	setTimeRange,
	snapMinutes,
	stripTimeRange,
} from '../src/views/time-block';

describe('time of day', () => {
	it('reads 24h and 12h times', () => {
		expect(parseTimeOfDay('09:30')).toBe(570);
		expect(parseTimeOfDay('9.05')).toBe(545);
		expect(parseTimeOfDay('9am')).toBe(540);
		expect(parseTimeOfDay('12am')).toBe(0);
		expect(parseTimeOfDay('1:15 PM')).toBe(795);
		expect(parseTimeOfDay('25:00')).toBeNull();
		expect(parseTimeOfDay('930')).toBeNull();
	});
});

describe('parseTimeBlock', () => {
	it('reads a range at the start of the text', () => {
		expect(parseTimeBlock('09:00 - 10:30 Write report')).toEqual({ start: 540, end: 630, title: 'Write report', endGuessed: false });
		expect(parseTimeBlock('9:00-9:45 Call')?.end).toBe(585);
	});
	it('takes the end from the Effort estimate or 30 minutes', () => {
		expect(parseTimeBlock('14:00 Gym', 90)).toEqual({ start: 840, end: 930, title: 'Gym', endGuessed: true });
		expect(parseTimeBlock('14:00 Gym')?.end).toBe(870);
	});
	it('ignores text without a leading time', () => {
		expect(parseTimeBlock('Call at 10:00')).toBeNull();
		expect(parseTimeBlock('2026 plan')).toBeNull();
	});
	it('wraps an end before the start to the end of the day', () => {
		expect(parseTimeBlock('23:00 - 01:00 Night')?.end).toBe(1440);
	});
});

describe('writing ranges', () => {
	it('formats, replaces and prepends', () => {
		expect(formatTimeRange({ start: 545, end: 600 })).toBe('09:05 - 10:00');
		expect(setTimeRange('09:00 - 10:00 Report', { start: 600, end: 660 })).toBe('10:00 - 11:00 Report');
		expect(setTimeRange('Report', { start: 600, end: 660 })).toBe('10:00 - 11:00 Report');
		expect(stripTimeRange('8am Run')).toBe('Run');
	});
});

describe('timeline maths', () => {
	const scale = { hourHeight: 48, startHour: 6 };
	it('converts between minutes and pixels', () => {
		expect(minutesToOffset(7 * 60, scale)).toBe(48);
		expect(offsetToMinutes(72, scale)).toBe(7 * 60 + 30);
	});
	it('snaps, moves and resizes inside the day', () => {
		expect(snapMinutes(68)).toBe(75);
		expect(snapMinutes(67)).toBe(60);
		expect(moveRange({ start: 540, end: 600 }, 50)).toEqual({ start: 585, end: 645 });
		expect(moveRange({ start: 1380, end: 1440 }, 60)).toEqual({ start: 1380, end: 1440 });
		expect(resizeRange({ start: 540, end: 600 }, -90)).toEqual({ start: 540, end: 555 });
		expect(resizeRange({ start: 540, end: 600 }, 22)).toEqual({ start: 540, end: 615 });
	});
});

describe('placeBlocks', () => {
	it('gives a lone block the full width', () => {
		expect(placeBlocks([{ id: 'a', start: 0, end: 60 }]).get('a')).toEqual({ offsetPercent: 0, spanPercent: 100 });
	});
	it('splits two overlapping blocks in halves', () => {
		const p = placeBlocks([
			{ id: 'a', start: 540, end: 600 },
			{ id: 'b', start: 570, end: 630 },
		]);
		expect(p.get('a')).toEqual({ offsetPercent: 0, spanPercent: 50 });
		expect(p.get('b')).toEqual({ offsetPercent: 50, spanPercent: 50 });
	});
	it('keeps blocks that do not overlap each other in the same column', () => {
		const p = placeBlocks([
			{ id: 'long', start: 540, end: 720 },
			{ id: 'x', start: 540, end: 600 },
			{ id: 'y', start: 630, end: 690 },
		]);
		expect(p.get('long')?.spanPercent).toBe(50);
		expect(p.get('x')).toEqual({ offsetPercent: 50, spanPercent: 50 });
		expect(p.get('y')).toEqual({ offsetPercent: 50, spanPercent: 50 });
	});
});
