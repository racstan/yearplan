// The common Reminders offered one click away on a Task's menu, and adding one to a Task. No `obsidian` import.
import { formatReminder, parseReminder } from '../tasks/fields';
import type { Reminder, Task } from '../tasks/task';

export interface QuickReminder {
	label: string;
	reminder: Reminder;
}

const pad = (n: number) => String(n).padStart(2, '0');
const fixedAt = (d: Date) =>
	`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Offers for `task` at `now`: fixed moments soon, then offsets from its Due and Scheduled dates when it has them. */
export function quickReminders(task: Task, now: Date, defaultTime = '09:00'): QuickReminder[] {
	const out: QuickReminder[] = [];
	const inOneHour = new Date(now.getTime() + 60 * 60 * 1000);
	inOneHour.setSeconds(0, 0);
	out.push({ label: 'In 1 hour', reminder: { kind: 'fixed', at: fixedAt(inOneHour) } });
	const evening = new Date(now);
	evening.setHours(20, 0, 0, 0);
	if (evening.getTime() - now.getTime() > 30 * 60 * 1000) {
		out.push({ label: 'This evening, 20:00', reminder: { kind: 'fixed', at: fixedAt(evening) } });
	}
	const [h, m] = defaultTime.split(':').map(Number);
	const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, h, m);
	out.push({ label: `Tomorrow, ${defaultTime}`, reminder: { kind: 'fixed', at: fixedAt(tomorrow) } });
	if (task.dueDate) {
		out.push(
			{ label: `On the Due date, ${defaultTime}`, reminder: { kind: 'relative', anchor: 'due', offsetMinutes: 0, atTime: defaultTime } },
			{ label: `1 day before Due, ${defaultTime}`, reminder: { kind: 'relative', anchor: 'due', offsetMinutes: -1440, atTime: defaultTime } },
			{ label: `1 week before Due, ${defaultTime}`, reminder: { kind: 'relative', anchor: 'due', offsetMinutes: -10080, atTime: defaultTime } },
		);
	}
	if (task.scheduledDate) {
		out.push({
			label: `On the Scheduled date, ${defaultTime}`,
			reminder: { kind: 'relative', anchor: 'scheduled', offsetMinutes: 0, atTime: defaultTime },
		});
	}
	return out.filter((q) => !hasReminder(task, q.reminder));
}

export function hasReminder(task: Task, reminder: Reminder): boolean {
	const spec = formatReminder(reminder);
	return task.reminders.some((r) => formatReminder(r) === spec);
}

/** The Task with `reminder` added (unchanged when it already has it). */
export function withReminder(task: Task, reminder: Reminder): Task {
	return hasReminder(task, reminder) ? task : { ...task, reminders: [...task.reminders, reminder] };
}

/** A spec typed by the user ('due-2d@18:00', '2026-04-08 09:00'); null when it is not one. */
export function parseTypedReminder(text: string): Reminder | null {
	return parseReminder(text);
}
