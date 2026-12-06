import { describe, expect, it } from 'vitest';
import { parseTasksInFile } from '../src/tasks/parse';
import { buildGoalTree, goalDeadlines, goalName, progressRatio, type PeriodOf } from '../src/views/goal-tree';

const files: Record<string, string[]> = {
	'Journal/2026.md': ['- [ ] Ship v1 #work 📅 2026-06-30', '- [ ] Run a marathon 📅 2026-10-01', '- [ ] Learn Spanish'],
	'Journal/2026-Q1.md': ['- [x] Beta out [goal:: Ship v1]', '- [ ] Docs done [goal:: [[Ship v1]]]', '- [ ] Stray milestone'],
	'Journal/2026-03.md': ['- [ ] 10k race [goal:: run a marathon]'],
	'Journal/2025.md': ['- [ ] Old goal'],
	'Notes/work.md': ['- [x] Write guide [goal:: Docs done]', '- [ ] Review guide [goal:: Docs done]', '- [x] Fix bug [goal:: Ship v1]', '- [ ] Unrelated'],
};
const tasks = Object.entries(files).flatMap(([path, lines]) => parseTasksInFile(lines.join('\n'), path));
const periodOf: PeriodOf = (path) => {
	const m = /^Journal\/(\d{4})(?:-(Q\d|\d{2}))?\.md$/.exec(path);
	if (!m) return null;
	return { year: Number(m[1]), period: !m[2] ? 'year' : m[2].startsWith('Q') ? 'quarter' : 'month' };
};

describe('buildGoalTree', () => {
	const tree = buildGoalTree(tasks, 2026, periodOf);
	it('takes Goals from the Yearly note of the Year only', () => {
		expect(tree.goals.map((g) => g.task.description)).toEqual(['Ship v1 #work', 'Run a marathon', 'Learn Spanish']);
	});
	it('hangs Milestones and Tasks under their Goal', () => {
		const ship = tree.goals[0];
		expect(ship.milestones.map((m) => m.task.description)).toEqual(['Beta out', 'Docs done']);
		expect(ship.milestones[1].tasks.map((t) => t.description)).toEqual(['Write guide', 'Review guide']);
		expect(ship.tasks.map((t) => t.description)).toEqual(['Fix bug']);
		expect(tree.goals[1].milestones.map((m) => m.task.description)).toEqual(['10k race']);
		expect(tree.looseMilestones.map((m) => m.task.description)).toEqual(['Stray milestone']);
	});
	it('counts progress over leaves', () => {
		const [ship, run, spanish] = tree.goals;
		// Beta out (itself, done) + Docs done (1 of 2) + Fix bug (done)
		expect(ship.progress).toEqual({ done: 3, total: 4 });
		expect(ship.milestones[1].progress).toEqual({ done: 1, total: 2 });
		expect(run.progress).toEqual({ done: 0, total: 1 });
		expect(spanish.progress).toEqual({ done: 0, total: 1 });
		expect(progressRatio(ship.progress)).toBe(0.75);
		expect(progressRatio({ done: 0, total: 0 })).toBe(0);
	});
	it('lists Goal deadlines', () => {
		expect(goalDeadlines(tree)).toEqual(['2026-06-30', '2026-10-01']);
	});
	it('names a Goal without tags or time range', () => {
		expect(goalName(tree.goals[0].task)).toBe('ship v1');
	});
});
