import { describe, expect, it } from 'vitest';
import { statusFromSymbol, type Task } from '../src/tasks/task';
import { parseTaskLine } from '../src/tasks/parse';
import { boardColumns, columnKeyOf } from '../src/task-views/board-model';
import { nextSort, noteName, tableRows } from '../src/task-views/table-model';
import { taskViewCount } from '../src/task-views/task-views';
import { priorityLine, replaceTaskLine, statusLine } from '../src/views/line-edit';
import { defaultViewState, normalizeViewState } from '../src/views/view-state';

const TODAY = '2026-12-07';
let n = 0;
function task(p: Partial<Task> & { symbol?: string } = {}): Task {
	const { symbol = ' ', ...rest } = p;
	return {
		path: 'a.md', lineNumber: n++, sectionHeading: null, indentation: '', listMarker: '-', status: statusFromSymbol(symbol),
		description: `task ${n}`, priority: 'none', createdDate: null, startDate: null, scheduledDate: null, dueDate: null,
		doneDate: null, cancelledDate: null, recurrence: null, id: '', dependsOn: [], blockLink: null, tags: [],
		estimateMinutes: null, clockStart: null, spentMinutes: null, reminders: [], goal: null, pinned: false, originalMarkdown: '', ...rest,
	};
}
const q = { sort: null, dir: 'asc' as const, showDone: false, filter: '' };
const d = (ts: Task[]) => ts.map((t) => t.description);

describe('table', () => {
	it('cycles sort asc, desc, off', () => {
		expect(nextSort(null, 'asc', 'due')).toEqual({ sort: 'due', dir: 'asc' });
		expect(nextSort('due', 'asc', 'due')).toEqual({ sort: 'due', dir: 'desc' });
		expect(nextSort('due', 'desc', 'due')).toEqual({ sort: null, dir: 'asc' });
		expect(nextSort('due', 'desc', 'task')).toEqual({ sort: 'task', dir: 'asc' });
	});
	it('hides done unless asked and sorts with empty last in both directions', () => {
		const ts = [task({ description: 'a', dueDate: '2026-12-09' }), task({ description: 'b' }), task({ description: 'c', dueDate: '2026-12-08' }), task({ description: 'x', symbol: 'x' })];
		expect(d(tableRows(ts, { ...q, sort: 'due' }))).toEqual(['c', 'a', 'b']);
		expect(d(tableRows(ts, { ...q, sort: 'due', dir: 'desc' }))).toEqual(['a', 'c', 'b']);
		expect(d(tableRows(ts, { ...q, showDone: true }))).toEqual(['a', 'b', 'c', 'x']);
	});
	it('sorts priority highest first when ascending', () => {
		const ts = [task({ description: 'l', priority: 'low' }), task({ description: 'h', priority: 'highest' }), task({ description: 'n' })];
		expect(d(tableRows(ts, { ...q, sort: 'priority' }))).toEqual(['h', 'n', 'l']);
	});
	it('filters on description, tags and path', () => {
		const ts = [task({ description: 'buy milk' }), task({ description: 'x', tags: ['#home'] }), task({ description: 'y', path: 'Work/plan.md' })];
		expect(d(tableRows(ts, { ...q, filter: 'MILK' }))).toEqual(['buy milk']);
		expect(d(tableRows(ts, { ...q, filter: '#home' }))).toEqual(['x']);
		expect(d(tableRows(ts, { ...q, filter: 'work plan' }))).toEqual(['y']);
	});
	it('names the note by file', () => expect(noteName('Work/plan.md')).toBe('plan'));
	it('counts open Tasks for the rail', () => {
		const ts = [task(), task(), task({ symbol: 'x' })];
		expect(taskViewCount('table', ts, TODAY)).toBe(2);
		expect(taskViewCount('board', ts, TODAY)).toBe(2);
	});
});

describe('board', () => {
	it('groups by status and keeps Done to 14 days', () => {
		const ts = [
			task({ description: 'a' }), task({ description: 'b', symbol: '/' }),
			task({ description: 'c', symbol: 'x', doneDate: '2026-12-01' }), task({ description: 'old', symbol: 'x', doneDate: '2026-11-01' }),
			task({ description: 'nodate', symbol: 'x' }), task({ description: 'cancelled', symbol: '-' }),
		];
		const cols = boardColumns(ts, 'status', TODAY);
		expect(cols.map((c) => [c.label, d(c.tasks)])).toEqual([['To do', ['a']], ['In progress', ['b']], ['Done', ['c']]]);
		expect(columnKeyOf(ts[1], 'status')).toBe('inProgress');
	});
	it('groups open Tasks by priority', () => {
		const ts = [task({ description: 'a', priority: 'high' }), task({ description: 'b' }), task({ description: 'c', symbol: 'x', priority: 'high' })];
		const cols = boardColumns(ts, 'priority', TODAY);
		expect(cols.map((c) => c.label)).toEqual(['Highest', 'High', 'Medium', 'Low', 'Lowest', 'None']);
		expect(d(cols[1].tasks)).toEqual(['a']);
		expect(d(cols[5].tasks)).toEqual(['b']);
	});
});

describe('line builders', () => {
	const parse = (line: string) => parseTaskLine(line, { path: 'a.md', lineNumber: 0 }) as Task;
	it('sets the status symbol', () => {
		expect(statusLine(parse('- [ ] write 📅 2026-12-09'), '/')).toBe('- [/] write 📅 2026-12-09');
	});
	it('reopening drops the done date', () => {
		expect(statusLine(parse('- [x] write ✅ 2026-12-01'), ' ')).toBe('- [ ] write');
	});
	it('rewrites priority', () => {
		expect(priorityLine(parse('- [ ] write 🔼 📅 2026-12-09'), 'highest')).toBe('- [ ] write 🔺 📅 2026-12-09');
		expect(priorityLine(parse('- [ ] write ⏫'), 'none')).toBe('- [ ] write');
	});
	it('is guarded by the original line', () => {
		const t = parse('- [ ] write');
		t.originalMarkdown = '- [ ] write';
		expect(replaceTaskLine('- [ ] write\nb', t, [statusLine(t, '/')])).toBe('- [/] write\nb');
		expect(replaceTaskLine('- [ ] changed\nb', t, [statusLine(t, '/')])).toBeNull();
	});
});

describe('view state', () => {
	it('defaults and normalizes table and board state', () => {
		const s = defaultViewState();
		expect([s.tableSort, s.tableDir, s.tableShowDone, s.boardBy]).toEqual([null, 'asc', false, 'status']);
		expect(normalizeViewState({ tableSort: 'due', tableDir: 'desc', tableShowDone: true, boardBy: 'priority' })).toMatchObject({ tableSort: 'due', tableDir: 'desc', tableShowDone: true, boardBy: 'priority' });
		expect(normalizeViewState({ tableSort: 'bogus', tableDir: 'x', tableShowDone: 1, boardBy: 'nope' })).toMatchObject({ tableSort: null, tableDir: 'asc', tableShowDone: false, boardBy: 'status' });
		expect(normalizeViewState({ taskView: 'board' }).taskView).toBe('board');
	});
});
