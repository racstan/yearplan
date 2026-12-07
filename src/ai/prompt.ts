// Pure: the prompt sent to the Backend: today's date, the user's request, the Tasks it may change (by ref) and the
// reply format that `parseChangeSet` reads. No `obsidian` import.
import { serializeTask } from '../tasks/serialize';
import { isOpen, type Task } from '../tasks/task';
import { taskRefs, type TaskRefs } from './change-set';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The Tasks the AI sees: open ones, those with the nearest date first, at most `max`. */
export function tasksForPrompt(all: readonly Task[], max: number): { tasks: Task[]; left: number } {
	const open = all.filter(isOpen);
	const key = (t: Task) => t.scheduledDate ?? t.dueDate ?? t.startDate ?? '9999-99-99';
	const sorted = [...open].sort((a, b) => key(a).localeCompare(key(b)) || a.path.localeCompare(b.path) || a.lineNumber - b.lineNumber);
	return { tasks: sorted.slice(0, Math.max(0, max)), left: Math.max(0, sorted.length - max) };
}

export const REPLY_FORMAT = `Reply with a short explanation, then exactly one \`\`\`json block:
{
  "summary": "one or two sentences on what you propose",
  "changes": [
    { "kind": "create", "text": "Task text with #tags", "scheduled": "YYYY-MM-DD", "due": "YYYY-MM-DD", "start": "YYYY-MM-DD", "estimate": "1h30m", "priority": "high", "note": "optional/Note path.md" },
    { "kind": "update", "ref": "t3", "scheduled": "YYYY-MM-DD", "due": null, "estimate": "45m", "priority": "medium", "text": "optional new text" },
    { "kind": "complete", "ref": "t4" },
    { "kind": "delete", "ref": "t5" },
    { "kind": "move", "ref": "t6", "note": "Projects/Other note.md" },
    { "kind": "journal", "period": "day", "date": "YYYY-MM-DD", "text": "Free text for the journal note" }
  ]
}
Rules:
- Only include the fields you change. A date of null removes it. Dates are YYYY-MM-DD. Estimates look like 30m, 2h or 1h30m.
- Priority is one of highest, high, medium, none, low, lowest.
- "ref" is the [tN] of a task listed below; never invent refs. Change each task at most once.
- A new task without "note" goes into the Daily note of its scheduled (else due) date, or today's.
- "journal" adds text to a Periodic note; period is day, week, month, quarter or year, and date is any day in it.
- Do not edit, create or delete any file yourself: the user approves each change and Yearplan writes it.
- If nothing should change, reply with an empty "changes" list.`;

/** The prompt and the refs of the Tasks it lists. */
export function buildPrompt(request: string, all: readonly Task[], today: string, maxTasks: number): { prompt: string; refs: TaskRefs } {
	const { tasks, left } = tasksForPrompt(all, maxTasks);
	const refs = taskRefs(tasks);
	const weekday = WEEKDAYS[new Date(`${today}T12:00:00Z`).getUTCDay()];
	const lines = [...refs].map(([ref, t]) => `[${ref}] ${serializeTask({ ...t, indentation: '' })}  (in ${t.path})`);
	const prompt = [
		'You are the planning assistant of Yearplan, a year-first planner in Obsidian. Tasks are Markdown lines in the Obsidian Tasks format (📅 due, ⏳ scheduled, 🛫 start, [estimate:: …] Effort estimate).',
		`Today is ${weekday} ${today}.`,
		'',
		'The user asks:',
		request.trim(),
		'',
		tasks.length ? `Open tasks (${tasks.length}${left ? `; ${left} more not shown` : ''}):` : 'There are no open tasks.',
		...lines,
		'',
		REPLY_FORMAT,
	].join('\n');
	return { prompt, refs };
}
