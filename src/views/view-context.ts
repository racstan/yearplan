// What each mode renderer of the yearplan view gets: the Tasks, today, and the view's actions.
import type { App } from 'obsidian';
import type { MomentFn } from '../journal/period';
import type { Task } from '../tasks/task';
import type { ViewState } from './view-state';
import type { ViewMode } from './calendar';
import type { TaskActions } from './task-actions';

export interface ViewContext {
	m: MomentFn;
	/** 'YYYY-MM-DD'. */
	today: string;
	/** The date shown, 'YYYY-MM-DD'. */
	date: string;
	tasks: Task[];
	actions: TaskActions;
	app: App;
	/** 'HH:mm' used for date-only Reminders. */
	reminderTime: string;
	/** Whether the reminders feature is on; off hides every reminder control. */
	reminders: boolean;
	/** Whether Quick capture is on; off hides every "new task" control. */
	quickCapture: boolean;
	/** Whether the task details window is on; off opens a Task's note line instead. */
	taskDetails: boolean;
	/** Whether natural-language dates in Quick capture are on. */
	naturalDates: boolean;
	/** Whether Postpone is on. */
	postpone: boolean;
	/** Whether subtask progress chips are on. */
	subtasks: boolean;
	/** Whether Blocked-by (chip and picker) is on. */
	dependencies: boolean;
	/** Whether time tracking is on. */
	timeTracking: boolean;
	/** Whether Pinned tasks are on (Pin and Unpin in the menus). */
	pinned: boolean;
	/** Saves a query text as a Saved filter (asks for a name); only set while Saved filters are on. */
	saveFilter?: (query: string) => void;
	/** Whether the Year heatmap is on. */
	yearHeatmap: boolean;
	goTo(mode: ViewMode, date: string): void;
	/** Opens quick capture for `date` (default: the date shown), with `text` filled in. */
	capture(date?: string, text?: string): void;
	/** The remembered view state (read-only here; change it with `patchView`). */
	view: ViewState;
	/** Remembers `patch` in the view state; `rerender` false leaves the screen to the caller. */
	patchView(patch: Partial<ViewState>, rerender?: boolean): void;
	isFolded(key: string): boolean;
	setFolded(key: string, folded: boolean): void;
}
