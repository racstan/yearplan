import { describe, expect, it } from 'vitest';
import { TaskStore } from '../src/index/task-store';
import { parseTasksInFile } from '../src/tasks/parse';

const md = (lines: string[]) => lines.join('\n');
const store = () => {
	const s = new TaskStore();
	s.setFile(
		'a.md',
		parseTasksInFile(
			md(['- [ ] A 📅 2026-03-01 [goal:: Ship v1]', '- [x] B 📅 2026-03-02 ✅ 2026-03-02', '- [ ] C ⏳ 2026-03-05 [goal:: [[Goals/Ship v1|v1]]]']),
			'a.md',
		),
	);
	s.setFile('b.md', parseTasksInFile(md(['- [ ] D 📅 2026-02-01', '- [/] E 📅 2026-03-10 [goal:: Other]']), 'b.md'));
	return s;
};
const names = (ts: { description: string }[]) => ts.map((t) => t.description);

describe('TaskStore', () => {
	it('lists all and open tasks', () => {
		expect(names(store().all())).toEqual(['A', 'B', 'C', 'D', 'E']);
		expect(names(store().open())).toEqual(['A', 'C', 'D', 'E']);
	});

	it('queries by date range, inclusive, on any field', () => {
		const s = store();
		expect(names(s.byDateRange('2026-03-01', '2026-03-02', 'due'))).toEqual(['A', 'B']);
		expect(names(s.byDateRange('2026-03-05', '2026-03-05', 'scheduled'))).toEqual(['C']);
		expect(names(s.byDateRange('2026-01-01', '2026-12-31', 'done'))).toEqual(['B']);
		expect(s.byDateRange('2027-01-01', '2027-12-31', 'due')).toEqual([]);
	});

	it('finds overdue open tasks', () => {
		expect(names(store().overdue('2026-03-02'))).toEqual(['A', 'D']);
		expect(names(store().overdue('2026-03-01'))).toEqual(['D']);
	});

	it('finds tasks by goal however it is written', () => {
		expect(names(store().byGoal('Ship v1'))).toEqual(['A', 'C']);
		expect(names(store().byGoal('[[ship v1]]'))).toEqual(['A', 'C']);
		expect(store().byGoal('Nope')).toEqual([]);
	});

	it('replaces, removes and renames files', () => {
		const s = store();
		s.setFile('a.md', parseTasksInFile('- [ ] Z', 'a.md'));
		expect(names(s.forFile('a.md'))).toEqual(['Z']);
		s.renameFile('a.md', 'c.md');
		expect(s.hasFile('a.md')).toBe(false);
		expect(s.forFile('c.md')[0].path).toBe('c.md');
		s.removeFile('b.md');
		expect(s.paths()).toEqual(['c.md']);
		s.setFile('c.md', []);
		expect(s.all()).toEqual([]);
	});
});
