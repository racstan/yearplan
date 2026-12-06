// Pure goal tree: Year Goals (Tasks in the Yearly note) → Milestones (Tasks in Quarterly or Monthly notes tied to a
// Goal by [goal:: ]) → Tasks tied to a Milestone or Goal, with progress. No `obsidian` import.
import { normalizeGoal } from '../index/task-store';
import type { Period } from '../journal/period';
import { isDone, type Task } from '../tasks/task';
import { stripTimeRange } from './time-block';

export type PeriodOf = (path: string) => { period: Period; year: number } | null;

export interface Progress {
	done: number;
	total: number;
}

export interface MilestoneNode {
	task: Task;
	tasks: Task[];
	progress: Progress;
}

export interface GoalNode {
	task: Task;
	milestones: MilestoneNode[];
	/** Tasks tied straight to the Goal. */
	tasks: Task[];
	progress: Progress;
}

export interface GoalTree {
	goals: GoalNode[];
	/** Milestones of the Year whose [goal:: ] matches no Goal (or that have none). */
	looseMilestones: MilestoneNode[];
}

/** The name other Tasks use in [goal:: ] to point at this Goal or Milestone. */
export function goalName(task: Task): string {
	const text = stripTimeRange(task.description)
		.replace(/(^|\s)#[^\s#]+/g, ' ')
		.trim();
	return normalizeGoal(text);
}

const leafProgress = (tasks: Task[]): Progress => ({ done: tasks.filter(isDone).length, total: tasks.length });

/** A Milestone counts its Tasks; with none it counts itself. */
function milestoneProgress(node: { task: Task; tasks: Task[] }): Progress {
	return node.tasks.length > 0 ? leafProgress(node.tasks) : leafProgress([node.task]);
}

export function progressRatio(p: Progress): number {
	return p.total === 0 ? 0 : p.done / p.total;
}

export function buildGoalTree(tasks: Task[], year: number, periodOf: PeriodOf): GoalTree {
	const goals: Task[] = [];
	const milestones: Task[] = [];
	const rest: Task[] = [];
	for (const task of tasks) {
		const p = periodOf(task.path);
		if (p && p.year === year && p.period === 'year') goals.push(task);
		else if (p && p.year === year && (p.period === 'quarter' || p.period === 'month')) milestones.push(task);
		else rest.push(task);
	}

	const byName = <T extends { task: Task }>(nodes: T[]) => {
		const map = new Map<string, T>();
		for (const n of nodes) {
			const name = goalName(n.task);
			if (name && !map.has(name)) map.set(name, n);
		}
		return map;
	};

	const goalNodes: GoalNode[] = goals.map((task) => ({ task, milestones: [], tasks: [], progress: { done: 0, total: 0 } }));
	const goalsByName = byName(goalNodes);
	const milestoneNodes: MilestoneNode[] = milestones.map((task) => ({ task, tasks: [], progress: { done: 0, total: 0 } }));
	const milestonesByName = byName(milestoneNodes);
	const loose: MilestoneNode[] = [];

	for (const node of milestoneNodes) {
		const goal = node.task.goal ? goalsByName.get(normalizeGoal(node.task.goal)) : undefined;
		if (goal) goal.milestones.push(node);
		else loose.push(node);
	}
	// Tasks in other notes, and Milestone-note Tasks that point at a Milestone rather than a Goal.
	for (const task of rest) {
		if (!task.goal) continue;
		const name = normalizeGoal(task.goal);
		const milestone = milestonesByName.get(name);
		if (milestone) {
			milestone.tasks.push(task);
			continue;
		}
		goalsByName.get(name)?.tasks.push(task);
	}

	for (const m of milestoneNodes) m.progress = milestoneProgress(m);
	for (const g of goalNodes) {
		const parts = [...g.milestones.map((m) => m.progress), leafProgress(g.tasks)];
		const sum = parts.reduce((a, b) => ({ done: a.done + b.done, total: a.total + b.total }), { done: 0, total: 0 });
		g.progress = sum.total > 0 ? sum : leafProgress([g.task]);
	}
	return { goals: goalNodes, looseMilestones: loose };
}

/** Due dates of the Year's Goals, for deadline marks. */
export function goalDeadlines(tree: GoalTree): string[] {
	return tree.goals.map((g) => g.task.dueDate).filter((d): d is string => d !== null);
}
