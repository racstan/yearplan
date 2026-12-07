// Adapted from obsidian-tasks (https://github.com/obsidian-tasks-group/obsidian-tasks), MIT License.
// Copyright (c) 2021 Clare Macrae, Ilyas Landikov and Martin Schenck
import type { Recurrence } from './recurrence-rule';

export type StatusType = 'TODO' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED';
export type Priority = 'highest' | 'high' | 'medium' | 'none' | 'low' | 'lowest';
export type ReminderAnchor = 'due' | 'scheduled' | 'start';

export type Reminder =
	| { kind: 'fixed'; at: string } // 'YYYY-MM-DD HH:mm'
	| { kind: 'relative'; anchor: ReminderAnchor; offsetMinutes: number; atTime?: string }; // atTime 'HH:mm'

export interface TaskStatus {
	symbol: string;
	type: StatusType;
}

export interface TaskLocation {
	path: string;
	/** 0-based line number in the file. */
	lineNumber: number;
	sectionHeading: string | null;
}

export interface Task extends TaskLocation {
	/** Leading whitespace and blockquote markers before the list marker. */
	indentation: string;
	/** '-', '*', '+', '1.' or '1)'. */
	listMarker: string;
	status: TaskStatus;
	/** Text without the fields below; hash tags stay in it. */
	description: string;
	priority: Priority;
	/** 'YYYY-MM-DD' or null. */
	createdDate: string | null;
	startDate: string | null;
	scheduledDate: string | null;
	dueDate: string | null;
	doneDate: string | null;
	cancelledDate: string | null;
	recurrence: Recurrence | null;
	id: string;
	dependsOn: string[];
	/** Without the leading space, e.g. '^abc123'. */
	blockLink: string | null;
	tags: string[];
	// yearplan fields (Dataview-style inline fields in both formats)
	estimateMinutes: number | null;
	reminders: Reminder[];
	/** 'YYYY-MM-DDTHH:mm' while the Task is clocked in, else null (`[clock:: …]`). */
	clockStart: string | null;
	/** Total minutes tracked (`[spent:: 1h30m]`), or null. */
	spentMinutes: number | null;
	goal: string | null;
	/** Pinned (`[pinned:: true]`): listed in the Pinned section of the sidebar. */
	pinned: boolean;
	/** The line as read; '' for tasks built in code. */
	originalMarkdown: string;
}

export function isDone(task: Task): boolean {
	return task.status.type === 'DONE' || task.status.type === 'CANCELLED';
}

export function isOpen(task: Task): boolean {
	return !isDone(task);
}

export function statusFromSymbol(symbol: string): TaskStatus {
	switch (symbol) {
		case '/':
			return { symbol, type: 'IN_PROGRESS' };
		case 'x':
		case 'X':
			return { symbol, type: 'DONE' };
		case '-':
			return { symbol, type: 'CANCELLED' };
		default:
			return { symbol, type: 'TODO' };
	}
}
