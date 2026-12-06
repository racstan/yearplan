// What each mode renderer of the yearplan view gets: the Tasks, the goal tree, today, and the view's actions.
import type { App } from 'obsidian';
import type { MomentFn } from '../journal/period';
import type { Task } from '../tasks/task';
import type { ViewMode } from './calendar';
import type { GoalTree } from './goal-tree';
import type { TaskActions } from './task-actions';

export interface ViewContext {
	m: MomentFn;
	/** 'YYYY-MM-DD'. */
	today: string;
	/** The date shown, 'YYYY-MM-DD'. */
	date: string;
	tasks: Task[];
	tree: GoalTree;
	actions: TaskActions;
	app: App;
	/** 'HH:mm' used for date-only Reminders. */
	reminderTime: string;
	goTo(mode: ViewMode, date: string): void;
	/** Opens quick capture for `date` (default: the date shown), with `text` filled in. */
	capture(date?: string, text?: string): void;
	isFolded(key: string): boolean;
	setFolded(key: string, folded: boolean): void;
}
