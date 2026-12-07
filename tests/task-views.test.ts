import { describe, expect, it } from 'vitest';
import { statusFromSymbol, type Task } from '../src/tasks/task';
import { normalizeTaskViewOptions, taskViewCount, taskViewGroups, TASK_VIEWS, type TaskViewId } from '../src/task-views/task-views';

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

const names = (id: TaskViewId, tasks: Task[], opts = {}) => taskViewGroups(id, tasks, TODAY, opts).map((g) => [g.label, g.tasks.map((t) => t.description)]);

describe('task views list', () => {
	it('has a switch id and icon for every view', () => {
		expect(TASK_VIEWS.map((v) => v.featureId)).toEqual(TASK_VIEWS.map((v) => `tasks.${v.id}`));
		expect(TASK_VIEWS.every((v) => v.icon && v.name)).toBe(true);
	});
});

describe('today', () => {
	it('groups overdue, earlier, then today and skips done and future tasks', () => {
		const tasks = [
			task({ description: 'a', dueDate: '2026-12-07' }),
			task({ description: 'b', scheduledDate: '2026-12-01' }),
			task({ description: 'c', startDate: TODAY }),
			task({ description: 'd', dueDate: '2026-12-08' }),
			task({ description: 'e', dueDate: '2026-12-01', symbol: 'x' }),
			task({ description: 'f', startDate: '2026-12-01', dueDate: '2026-12-20' }),
			task({ description: 'g', scheduledDate: '2026-12-01', dueDate: '2026-12-20' }),
			task({ description: 'h', dueDate: '2026-12-02', scheduledDate: '2026-12-01' }),
			task({ description: 'i', startDate: '2026-12-01' }),
		];
		expect(names('today', tasks)).toEqual([['Overdue', ['h']], ['Earlier', ['b', 'g', 'i']], ['Today', ['a', 'c']]]);
	});
	it('omits empty groups', () => {
		expect(names('today', [task({ dueDate: '2026-12-07', description: 'a' })])).toEqual([['Today', ['a']]]);
		expect(names('today', [])).toEqual([]);
	});
});

describe('upcoming', () => {
	it('groups by day from tomorrow to today + N, by scheduled else due else start', () => {
		const tasks = [
			task({ description: 'a', dueDate: '2026-12-08' }),
			task({ description: 'b', scheduledDate: '2026-12-08', dueDate: '2026-12-30' }),
			task({ description: 'c', startDate: '2026-12-10' }),
			task({ description: 'd', dueDate: '2026-12-21' }),
			task({ description: 'e', dueDate: '2026-12-22' }),
			task({ description: 'f', dueDate: TODAY }),
		];
		const g = taskViewGroups('upcoming', tasks, TODAY);
		expect(g.map((x) => [x.key, x.date, x.tasks.map((t) => t.description)])).toEqual([
			['2026-12-08', '2026-12-08', ['a', 'b']],
			['2026-12-10', '2026-12-10', ['c']],
			['2026-12-21', '2026-12-21', ['d']],
		]);
		expect(names('upcoming', tasks, { upcomingDays: 2 }).map((x) => x[0])).toEqual(['2026-12-08']);
	});
});

describe('inbox, in progress, flagged', () => {
	it('inbox keeps open tasks with no date', () => {
		const tasks = [task({ description: 'a' }), task({ description: 'b', dueDate: TODAY }), task({ description: 'c', symbol: 'x' })];
		expect(names('inbox', tasks)).toEqual([['Inbox', ['a']]]);
	});
	it('in progress keeps status IN_PROGRESS', () => {
		const tasks = [task({ description: 'a', symbol: '/' }), task({ description: 'b' })];
		expect(names('inProgress', tasks)).toEqual([['In progress', ['a']]]);
	});
	it('flagged keeps highest and high, highest first', () => {
		const tasks = [
			task({ description: 'a', priority: 'high' }),
			task({ description: 'b', priority: 'highest' }),
			task({ description: 'c', priority: 'medium' }),
			task({ description: 'd', priority: 'highest', symbol: 'x' }),
		];
		expect(names('flagged', tasks)).toEqual([['Flagged', ['b', 'a']]]);
	});
});

describe('tags', () => {
	it('lists a task under each tag, tags A-Z, untagged and done left out', () => {
		const tasks = [
			task({ description: 'a', tags: ['#work', '#home'] }),
			task({ description: 'b', tags: ['#home'] }),
			task({ description: 'c' }),
			task({ description: 'd', tags: ['#work'], symbol: 'x' }),
		];
		expect(names('tags', tasks)).toEqual([['#home', ['a', 'b']], ['#work', ['a']]]);
	});
	it('counts a task with several tags once', () => {
		const tasks = [task({ tags: ['#a', '#b'] })];
		expect(taskViewCount('tags', tasks, TODAY)).toBe(1);
	});
});

describe('review', () => {
	it('sorts tasks into overdue, stalled and long undated', () => {
		const tasks = [
			task({ description: 'over', dueDate: '2026-12-01' }),
			task({ description: 'stall', startDate: '2026-11-01' }),
			task({ description: 'recentStart', startDate: '2026-12-01' }),
			task({ description: 'stallFuture', startDate: '2026-11-01', dueDate: '2026-12-20' }),
			task({ description: 'stallSched', startDate: '2026-11-01', scheduledDate: '2026-12-10' }),
			task({ description: 'old', createdDate: '2026-10-01' }),
			task({ description: 'new', createdDate: '2026-12-05' }),
			task({ description: 'oldDone', createdDate: '2026-10-01', symbol: 'x' }),
			task({ description: 'oldDated', createdDate: '2026-10-01', dueDate: '2026-12-30' }),
		];
		expect(names('review', tasks)).toEqual([['Overdue', ['over']], ['Stalled', ['stall']], ['Long undated', ['old']]]);
	});
	it('uses the stall days setting', () => {
		const tasks = [task({ description: 'a', startDate: '2026-12-01' })];
		expect(names('review', tasks)).toEqual([]);
		expect(names('review', tasks, { stallDays: 3 })).toEqual([['Stalled', ['a']]]);
	});
});

describe('completed', () => {
	it('groups the last 30 days by done day, newest first, cancelled by its own date', () => {
		const tasks = [
			task({ description: 'a', symbol: 'x', doneDate: '2026-12-05' }),
			task({ description: 'b', symbol: 'x', doneDate: '2026-12-07' }),
			task({ description: 'c', symbol: '-', cancelledDate: '2026-12-05' }),
			task({ description: 'd', symbol: 'x', doneDate: '2026-11-07' }),
			task({ description: 'e', symbol: 'x', doneDate: '2026-11-06' }),
			task({ description: 'f', symbol: 'x' }),
			task({ description: 'g', doneDate: '2026-12-05' }),
		];
		expect(names('completed', tasks)).toEqual([['2026-12-07', ['b']], ['2026-12-05', ['a', 'c']], ['2026-11-07', ['d']]]);
	});
});

describe('sorting', () => {
	it('sorts by priority, then date, then description', () => {
		const tasks = [
			task({ description: 'z', dueDate: '2026-12-07' }),
			task({ description: 'b', dueDate: '2026-12-07' }),
			task({ description: 'm', dueDate: '2026-12-06', priority: 'low' }),
			task({ description: 'n', dueDate: '2026-12-05' }),
			task({ description: 'h', dueDate: '2026-12-07', priority: 'high' }),
		];
		expect(names('today', tasks)[0]).toEqual(['Overdue', ['n', 'm']]);
		expect(names('today', tasks)[1]).toEqual(['Today', ['h', 'b', 'z']]);
	});
});

describe('options', () => {
	it('normalizes with defaults', () => {
		expect(normalizeTaskViewOptions(undefined)).toEqual({ upcomingDays: 14, stallDays: 14, eventsDays: 14 });
		expect(normalizeTaskViewOptions({ upcomingDays: 30, stallDays: 0 })).toEqual({ upcomingDays: 30, stallDays: 14, eventsDays: 14 });
		expect(normalizeTaskViewOptions({ upcomingDays: '3' })).toEqual({ upcomingDays: 14, stallDays: 14, eventsDays: 14 });
	});
});
