// Pure in-memory task store: tasks grouped by file path, with the queries views and reminders need.
import { isOpen, type Task } from '../tasks/task';

export type TaskDateField = 'created' | 'start' | 'scheduled' | 'due' | 'done' | 'cancelled';

const FIELD_KEY = {
	created: 'createdDate',
	start: 'startDate',
	scheduled: 'scheduledDate',
	due: 'dueDate',
	done: 'doneDate',
	cancelled: 'cancelledDate',
} as const;

/** '[[Projects/Ship v1|alias]]' or 'Ship v1' → 'ship v1', so a goal matches however it is written. */
export function normalizeGoal(goal: string): string {
	let g = goal.trim();
	const link = /^\[\[(.*)\]\]$/.exec(g);
	if (link) g = link[1];
	g = g.split('|')[0].split('#')[0];
	g = g.slice(g.lastIndexOf('/') + 1);
	return g.trim().toLowerCase();
}

export class TaskStore {
	private readonly files = new Map<string, Task[]>();

	setFile(path: string, tasks: Task[]): void {
		if (tasks.length === 0) this.files.delete(path);
		else this.files.set(path, tasks);
	}

	removeFile(path: string): void {
		this.files.delete(path);
	}

	renameFile(oldPath: string, newPath: string): void {
		const tasks = this.files.get(oldPath);
		if (!tasks) return;
		this.files.delete(oldPath);
		this.files.set(
			newPath,
			tasks.map((t) => ({ ...t, path: newPath })),
		);
	}

	hasFile(path: string): boolean {
		return this.files.has(path);
	}

	forFile(path: string): Task[] {
		return this.files.get(path) ?? [];
	}

	paths(): string[] {
		return [...this.files.keys()];
	}

	all(): Task[] {
		return [...this.files.values()].flat();
	}

	open(): Task[] {
		return this.all().filter(isOpen);
	}

	/** Tasks whose `field` date lies in [from, to] (inclusive, 'YYYY-MM-DD'). */
	byDateRange(from: string, to: string, field: TaskDateField): Task[] {
		const key = FIELD_KEY[field];
		return this.all().filter((t) => {
			const d = t[key];
			return d !== null && d >= from && d <= to;
		});
	}

	/** Open tasks due before `today`. */
	overdue(today: string): Task[] {
		return this.open().filter((t) => t.dueDate !== null && t.dueDate < today);
	}

	byGoal(goal: string): Task[] {
		const wanted = normalizeGoal(goal);
		return this.all().filter((t) => t.goal !== null && normalizeGoal(t.goal) === wanted);
	}
}
