// Pure: the Board view's columns. No obsidian import. Written for Yearplan.
import { addDays } from '../tasks/dates';
import { isOpen, type Priority, type Task } from '../tasks/task';
import { compareTasks } from './task-views';

export const BOARD_GROUPS = ['status', 'priority'] as const;
export type BoardGroup = (typeof BOARD_GROUPS)[number];

export function isBoardGroup(v: unknown): v is BoardGroup {
	return v === 'status' || v === 'priority';
}

/** Days the Done column looks back, by done date. */
export const BOARD_DONE_DAYS = 14;

export interface BoardColumn {
	/** 'todo' | 'inProgress' | 'done', or a priority name. */
	key: string;
	label: string;
	tasks: Task[];
	/** What dropping a Task here sets. */
	set: { status: string } | { priority: Priority };
}

const PRIORITY_COLUMNS: readonly { key: Priority; label: string }[] = [
	{ key: 'highest', label: 'Highest' },
	{ key: 'high', label: 'High' },
	{ key: 'medium', label: 'Medium' },
	{ key: 'low', label: 'Low' },
	{ key: 'lowest', label: 'Lowest' },
	{ key: 'none', label: 'None' },
];

/** Status symbols a drop writes. */
export const STATUS_SYMBOL = { todo: ' ', inProgress: '/', done: 'x' } as const;

function sorted(tasks: Task[]): Task[] {
	return [...tasks].sort(compareTasks);
}

/** Columns for `tasks`. Status: To do, In progress, Done (done in the last 14 days; cancelled Tasks are left out). Priority: open Tasks only. */
export function boardColumns(tasks: Task[], by: BoardGroup, today: string): BoardColumn[] {
	if (by === 'priority') {
		const open = tasks.filter(isOpen);
		return PRIORITY_COLUMNS.map((c) => ({ key: c.key, label: c.label, tasks: sorted(open.filter((t) => t.priority === c.key)), set: { priority: c.key } }));
	}
	const first = addDays(today, -BOARD_DONE_DAYS);
	const done = tasks.filter((t) => t.status.type === 'DONE' && t.doneDate !== null && t.doneDate >= first && t.doneDate <= today);
	return [
		{ key: 'todo', label: 'To do', tasks: sorted(tasks.filter((t) => t.status.type === 'TODO')), set: { status: STATUS_SYMBOL.todo } },
		{ key: 'inProgress', label: 'In progress', tasks: sorted(tasks.filter((t) => t.status.type === 'IN_PROGRESS')), set: { status: STATUS_SYMBOL.inProgress } },
		{ key: 'done', label: 'Done', tasks: sorted(done), set: { status: STATUS_SYMBOL.done } },
	];
}

/** The column key a Task is in (for dropping on its own column to do nothing). */
export function columnKeyOf(t: Task, by: BoardGroup): string {
	if (by === 'priority') return t.priority;
	return t.status.type === 'IN_PROGRESS' ? 'inProgress' : t.status.type === 'DONE' ? 'done' : 'todo';
}
