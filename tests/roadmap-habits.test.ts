import { describe, expect, it } from 'vitest';
import { parseTaskLine } from '../src/tasks/parse';
import type { Task } from '../src/tasks/task';
import { habitsOf, habitStats, heatmapWeeks } from '../src/task-views/habits-model';
import { roadmapBar, roadmapRows } from '../src/task-views/roadmap-model';
import { taskViewCount } from '../src/task-views/task-views';
import { roadmapDatesLine } from '../src/views/line-edit';
import { normalizeViewState } from '../src/views/view-state';

const TODAY = '2026-12-07'; // a Monday

function t(line: string, path = 'a.md', n = 0): Task {
	const task = parseTaskLine(line, { path, lineNumber: n });
	if (!task) throw new Error(line);
	return task;
}

describe('roadmapBar', () => {
	it('uses start, else scheduled, to due', () => {
		expect(roadmapBar(t('- [ ] a 🛫 2026-12-01 📅 2026-12-10'))).toMatchObject({ start: '2026-12-01', end: '2026-12-10' });
		expect(roadmapBar(t('- [ ] a ⏳ 2026-12-02 📅 2026-12-10'))).toMatchObject({ start: '2026-12-02', end: '2026-12-10' });
		expect(roadmapBar(t('- [ ] a 🛫 2026-12-01 ⏳ 2026-12-03 📅 2026-12-10'))).toMatchObject({ start: '2026-12-01', end: '2026-12-10' });
	});
	it('draws one day for a single date', () => {
		expect(roadmapBar(t('- [ ] a 📅 2026-12-10'))).toMatchObject({ start: '2026-12-10', end: '2026-12-10' });
		expect(roadmapBar(t('- [ ] a ⏳ 2026-12-10'))).toMatchObject({ start: '2026-12-10', end: '2026-12-10' });
		expect(roadmapBar(t('- [ ] a 🛫 2026-12-10'))).toMatchObject({ start: '2026-12-10', end: '2026-12-10' });
	});
	it('skips undated and done Tasks, and clamps a due date before the start', () => {
		expect(roadmapBar(t('- [ ] a'))).toBeNull();
		expect(roadmapBar(t('- [x] a 📅 2026-12-10 ✅ 2026-12-09'))).toBeNull();
		expect(roadmapBar(t('- [ ] a 🛫 2026-12-10 📅 2026-12-01'))).toMatchObject({ start: '2026-12-10', end: '2026-12-10' });
	});
});

describe('roadmapRows', () => {
	const ts = [
		t('- [ ] late 📅 2026-12-20 #b', 'Work/plan.md', 1),
		t('- [ ] early 📅 2026-12-05 #b #a', 'Work/plan.md', 2),
		t('- [ ] other 📅 2026-12-06', 'Home/chores.md', 3),
		t('- [ ] nodate', 'Home/chores.md', 4),
	];
	it('groups by note, sorted by label then start', () => {
		const rows = roadmapRows(ts, 'note');
		expect(rows.map((r) => r.label)).toEqual(['chores', 'plan']);
		expect(rows[1].bars.map((b) => b.task.description)).toEqual(['early #b #a', 'late #b']);
	});
	it('groups by first tag with untagged last', () => {
		const rows = roadmapRows(ts, 'tag');
		expect(rows.map((r) => r.label)).toEqual(['#b', 'No tag']);
		expect(rows[0].bars).toHaveLength(2);
	});
	it('counts bars for the rail', () => {
		expect(taskViewCount('roadmap', ts, TODAY)).toBe(3);
	});
});

describe('roadmapDatesLine', () => {
	it('rewrites start and due', () => {
		expect(roadmapDatesLine(t('- [ ] a 🛫 2026-12-01 📅 2026-12-10'), '2026-12-03', '2026-12-12')).toBe('- [ ] a 🛫 2026-12-03 📅 2026-12-12');
	});
	it('moves the scheduled date when there is no start', () => {
		expect(roadmapDatesLine(t('- [ ] a ⏳ 2026-12-02 📅 2026-12-10'), '2026-12-04', '2026-12-12')).toBe('- [ ] a ⏳ 2026-12-04 📅 2026-12-12');
	});
	it('moves a due-only bar and adds a start when it is stretched', () => {
		expect(roadmapDatesLine(t('- [ ] a 📅 2026-12-10'), '2026-12-12', '2026-12-12')).toBe('- [ ] a 📅 2026-12-12');
		expect(roadmapDatesLine(t('- [ ] a 📅 2026-12-10'), '2026-12-08', '2026-12-10')).toBe('- [ ] a 🛫 2026-12-08 📅 2026-12-10');
	});
	it('adds a due date to a one-day start or scheduled bar that grew', () => {
		expect(roadmapDatesLine(t('- [ ] a ⏳ 2026-12-10'), '2026-12-10', '2026-12-14')).toBe('- [ ] a ⏳ 2026-12-10 📅 2026-12-14');
		expect(roadmapDatesLine(t('- [ ] a 🛫 2026-12-10'), '2026-12-11', '2026-12-11')).toBe('- [ ] a 🛫 2026-12-11');
	});
});

describe('habitsOf', () => {
	const open = (d: string, path = 'h.md') => t(`- [ ] Run 🔁 every day 📅 ${d}`, path);
	const done = (d: string, doneOn = d, path = 'h.md') => t(`- [x] Run 🔁 every day 📅 ${d} ✅ ${doneOn}`, path);

	it('groups one habit per note and description with its history', () => {
		const hs = habitsOf([done('2026-12-05'), done('2026-12-06'), open('2026-12-07'), done('2026-12-01', '2026-12-01', 'other.md'), t('- [ ] Not a habit')]);
		expect(hs.map((h) => [h.path, h.history.length, h.open !== null])).toEqual([['h.md', 2, true], ['other.md', 1, false]]);
		expect(hs[0].recurrence).toBe('every day');
	});

	it('counts a streak by occurrence and ends it on a missed one', () => {
		const h = habitsOf([done('2026-12-03'), done('2026-12-04'), done('2026-12-06'), open('2026-12-07')])[0];
		// 3rd, 4th linked; 5th missed; 6th alone. Next occurrence (7th) is today, so the streak of 1 is alive.
		expect(habitStats(h, TODAY)).toMatchObject({ bestStreak: 2, currentStreak: 1, total: 3, recent: 3 });
	});

	it('breaks the current streak once the next occurrence has passed', () => {
		const h = habitsOf([done('2026-12-02'), done('2026-12-03'), done('2026-12-04'), open('2026-12-05')])[0];
		expect(habitStats(h, TODAY)).toMatchObject({ bestStreak: 3, currentStreak: 0 });
	});

	it('keeps a streak done late, and counts the last 30 days only', () => {
		const h = habitsOf([done('2026-12-05', '2026-12-07'), done('2026-12-06', '2026-12-07'), done('2026-10-01'), open('2026-12-07')])[0];
		expect(habitStats(h, TODAY)).toMatchObject({ currentStreak: 2, recent: 1, total: 3 });
	});

	it('builds the heatmap: 26 Monday-first weeks ending this week, today marked', () => {
		const h = habitsOf([done('2026-12-05'), done('2026-12-05'), open('2026-12-07')])[0];
		const weeks = heatmapWeeks(h, TODAY);
		expect(weeks).toHaveLength(26);
		expect(weeks[25][0]).toMatchObject({ date: '2026-12-07', today: true, future: false });
		expect(weeks[25][1].future).toBe(true);
		expect(weeks[24][5]).toMatchObject({ date: '2026-12-05', count: 2, level: 2 });
		expect(weeks[0][0].date).toBe('2026-06-15');
	});

	it('counts one open occurrence per habit for the rail', () => {
		expect(taskViewCount('habits', [done('2026-12-06'), open('2026-12-07'), open('2026-12-07', 'x.md')], TODAY)).toBe(2);
	});
});

describe('view state', () => {
	it('remembers and normalizes the roadmap choices', () => {
		expect(normalizeViewState({}).roadmapScale).toBe('Week');
		expect(normalizeViewState({ roadmapScale: 'Month', roadmapBy: 'tag' })).toMatchObject({ roadmapScale: 'Month', roadmapBy: 'tag' });
		expect(normalizeViewState({ roadmapScale: 'Year', roadmapBy: 'x' })).toMatchObject({ roadmapScale: 'Week', roadmapBy: 'note' });
		expect(normalizeViewState({ taskView: 'habits' }).taskView).toBe('habits');
	});
});
