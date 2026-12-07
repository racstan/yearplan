// Pure: subtasks (the Tasks indented below a Task) and blockers (⛔ dependsOn → 🆔 id).
import { isOpen, type Task } from './task';

/** Width of the leading whitespace (a tab counts as 4); blockquote markers are ignored. */
function indentWidth(task: Task): number {
	let w = 0;
	for (const ch of task.indentation) {
		if (ch === '\t') w += 4;
		else if (ch === ' ') w += 1;
	}
	return w;
}

/**
 * The Tasks directly below `task` in the same file with deeper indentation, until a Task at the same or shallower
 * indentation. Only direct children: grandchildren belong to their own parent. `tasks` may hold other files.
 */
export function childrenOf(task: Task, tasks: readonly Task[]): Task[] {
	const base = indentWidth(task);
	const below = tasks.filter((t) => t.path === task.path && t.lineNumber > task.lineNumber).sort((a, b) => a.lineNumber - b.lineNumber);
	const out: Task[] = [];
	let childWidth: number | null = null;
	for (const t of below) {
		const w = indentWidth(t);
		if (w <= base) break;
		if (childWidth === null) childWidth = w;
		if (w <= childWidth) out.push(t);
	}
	return out;
}

/** All descendants of `task` (children, their children…). */
export function descendantsOf(task: Task, tasks: readonly Task[]): Task[] {
	const out: Task[] = [];
	for (const c of childrenOf(task, tasks)) out.push(c, ...descendantsOf(c, tasks));
	return out;
}

/** Done and total over all descendants; cancelled Tasks count as done. `total` 0 means no subtasks. */
export function progressOf(task: Task, tasks: readonly Task[]): { done: number; total: number } {
	const all = descendantsOf(task, tasks);
	return { done: all.filter((t) => !isOpen(t)).length, total: all.length };
}

/** Open Tasks whose `id` is in `task.dependsOn`. */
export function blockersOf(task: Task, allTasks: readonly Task[]): Task[] {
	if (task.dependsOn.length === 0) return [];
	const ids = new Set(task.dependsOn);
	return allTasks.filter((t) => t.id !== '' && ids.has(t.id) && isOpen(t) && t !== task);
}

const ID_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** A short random id (6 chars, like the Tasks plugin) that no Task in `tasks` uses; `random` returns [0, 1). */
export function newTaskId(tasks: readonly Task[], random: () => number = Math.random): string {
	const used = new Set(tasks.map((t) => t.id));
	for (;;) {
		let id = '';
		for (let i = 0; i < 6; i++) id += ID_CHARS[Math.floor(random() * ID_CHARS.length)];
		if (!used.has(id)) return id;
	}
}

/**
 * Makes `blocked` depend on `blocker`: the new Task states. `blocker` gets an id when it has none; `blocked` gets that
 * id added to its `dependsOn` (once). Returns null when a Task cannot block itself.
 */
export function addBlocker(blocked: Task, blocker: Task, tasks: readonly Task[], random?: () => number): { blocked: Task; blocker: Task } | null {
	if (blocked.path === blocker.path && blocked.lineNumber === blocker.lineNumber) return null;
	const id = blocker.id || newTaskId(tasks, random);
	return {
		blocker: { ...blocker, id },
		blocked: { ...blocked, dependsOn: blocked.dependsOn.includes(id) ? blocked.dependsOn : [...blocked.dependsOn, id] },
	};
}
