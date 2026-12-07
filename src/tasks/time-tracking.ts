// Pure: time tracking on a Task line. `[clock:: YYYY-MM-DDTHH:mm]` while clocked in, `[spent:: 1h30m]` total.
import type { Task } from './task';

/** Local 'YYYY-MM-DDTHH:mm' for a Date. */
export function formatClock(now: Date): string {
	const p = (n: number) => String(n).padStart(2, '0');
	return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}T${p(now.getHours())}:${p(now.getMinutes())}`;
}

/** A Date from a clock value (local time), or null when malformed. */
export function parseClock(clock: string): Date | null {
	const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(clock);
	if (!m) return null;
	return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
}

export function isClockedIn(task: Task): boolean {
	return task.clockStart !== null;
}

/** Whole minutes since the Task was clocked in (rounded), 0 when not clocked in; never negative. */
export function runningMinutes(task: Task, now: Date): number {
	const start = task.clockStart ? parseClock(task.clockStart) : null;
	if (!start) return 0;
	return Math.max(0, Math.round((now.getTime() - start.getTime()) / 60_000));
}

/** The Task clocked in at `now`; clocking in a running Task changes nothing. */
export function clockIn(task: Task, now: Date): Task {
	return task.clockStart ? task : { ...task, clockStart: formatClock(now) };
}

/** The Task clocked out at `now`: the rounded minutes are added to `spentMinutes` and the clock is removed. */
export function clockOut(task: Task, now: Date): Task {
	if (!task.clockStart) return task;
	const minutes = runningMinutes(task, now);
	return { ...task, clockStart: null, spentMinutes: minutes > 0 || task.spentMinutes !== null ? (task.spentMinutes ?? 0) + minutes : null };
}

/** The Tasks currently clocked in (should be at most one). */
export function runningTasks(tasks: readonly Task[]): Task[] {
	return tasks.filter(isClockedIn);
}

/** '0:42', '1:05'. */
export function formatRunning(minutes: number): string {
	return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}
