import { describe, expect, it } from 'vitest';
import { carryOverCopySection, carryOverTasks, groupByNote } from '../src/journal/carry-over';
import { parseTasksInFile } from '../src/tasks/parse';

const dailyDate = (path: string) => /^Daily\/(\d{4}-\d{2}-\d{2})\.md$/.exec(path)?.[1] ?? null;
const file = (path: string, lines: string[]) => parseTasksInFile(lines.join('\n'), path);
const names = (ts: { description: string }[]) => ts.map((t) => t.description);
const TODAY = '2026-12-06';

describe('carryOverTasks', () => {
	const tasks = [
		...file('Daily/2026-12-04.md', ['- [ ] old A', '- [x] done B']),
		...file('Daily/2026-12-05.md', ['- [ ] yesterday C', '- [-] cancelled D']),
		...file('Daily/2026-12-06.md', ['- [ ] today E 📅 2026-12-01']),
		...file('Daily/2026-12-07.md', ['- [ ] future F']),
		...file('Daily/2026-10-01.md', ['- [ ] ancient G']),
		...file('Projects/x.md', ['- [ ] late H 📅 2026-12-02', '- [ ] sched I ⏳ 2026-12-03', '- [ ] fine J 📅 2026-12-06', '- [ ] not started K 📅 2026-12-01 🛫 2026-12-20']),
		...file('Daily/2026-12-03.md', ['- [ ] both L 📅 2026-12-01']),
	];

	it('selects unfinished earlier Daily note tasks and late tasks, oldest first', () => {
		expect(names(carryOverTasks(tasks, TODAY, { dailyDate }))).toEqual(['late H', 'both L', 'sched I', 'old A', 'yesterday C']);
	});

	it('does not repeat a task, and skips today, future, not-started and finished ones', () => {
		const out = names(carryOverTasks([...tasks, ...tasks], TODAY, { dailyDate }));
		expect(out.filter((n) => n === 'old A')).toHaveLength(1);
		for (const n of ['today E', 'future F', 'not started K', 'done B', 'cancelled D', 'fine J']) expect(out).not.toContain(n);
	});

	it('honours the lookback window for Daily notes only', () => {
		expect(names(carryOverTasks(tasks, TODAY, { dailyDate, lookbackDays: 30 }))).not.toContain('ancient G');
		expect(names(carryOverTasks(tasks, TODAY, { dailyDate, lookbackDays: 90 }))).toContain('ancient G');
		const short = names(carryOverTasks(tasks, TODAY, { dailyDate, lookbackDays: 1 }));
		expect(short).toContain('yesterday C');
		expect(short).not.toContain('old A');
		expect(short).toContain('late H'); // late tasks are not limited by lookback
	});

	it('groups by note', () => {
		const g = groupByNote(carryOverTasks(tasks, TODAY, { dailyDate }));
		expect(g.map((x) => x.path)).toEqual(['Projects/x.md', 'Daily/2026-12-03.md', 'Daily/2026-12-04.md', 'Daily/2026-12-05.md']);
	});
});

describe('carryOverCopySection', () => {
	const tasks = [...file('Daily/2026-12-04.md', ['- [ ] a']), ...file('Daily/2026-12-05.md', ['- [ ] b 📅 2026-12-09', '- [x] c', '- [/] d'])];
	it('copies the previous Daily note unfinished tasks under a heading', () => {
		expect(carryOverCopySection(tasks, TODAY, dailyDate)).toBe('## Carried over\n\n- [ ] b 📅 2026-12-09\n- [/] d\n');
	});
	it('is empty when there is nothing to copy', () => {
		expect(carryOverCopySection([], TODAY, dailyDate)).toBe('');
		expect(carryOverCopySection(file('Daily/2026-12-05.md', ['- [x] z']), TODAY, dailyDate)).toBe('');
	});
});
