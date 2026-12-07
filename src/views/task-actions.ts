// Thin Obsidian adapter: what the yearplan view does to Task lines (open, complete, place as a Time block, capture).
import { MarkdownView, Notice, TFile, type App } from 'obsidian';
import { m as moment } from '../journal/moment';
import { completeTask } from '../tasks/recurrence';
import { serializeTask } from '../tasks/serialize';
import { withReminder } from '../reminders/quick-reminders';
import { formatReminder } from '../tasks/fields';
import type { Priority, Reminder, Task } from '../tasks/task';
import type { Journal } from '../journal/journal';
import { addBlocker } from '../tasks/hierarchy';
import type { PostponeBy } from '../tasks/postpone';
import { isClockedIn } from '../tasks/time-tracking';
import { appendLine, captureLine, clockLine, postponeLine, priorityLine, replaceTaskLine, roadmapDatesLine, statusLine, timeBlockLine, type CaptureInput } from './line-edit';
import { movedDates } from './calendar';
import type { TimeRange } from './time-block';

const CHANGED = 'That task has changed in its note; nothing was done.';

export class TaskActions {
	constructor(
		private readonly app: App,
		private readonly journal: Journal,
	) {}

	/** Opens the Task's note with the cursor on its line. */
	async open(task: Task, newLeaf = false): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(task.path);
		if (!(file instanceof TFile)) return;
		const leaf = this.app.workspace.getLeaf(newLeaf);
		await leaf.openFile(file, { eState: { line: task.lineNumber } });
		const view = leaf.view;
		if (view instanceof MarkdownView) {
			view.editor.setCursor({ line: task.lineNumber, ch: 0 });
			view.editor.scrollIntoView({ from: { line: task.lineNumber, ch: 0 }, to: { line: task.lineNumber, ch: 0 } }, true);
		}
	}

	/** Completes the Task on its own line (and adds the next occurrence when it recurs). */
	async complete(task: Task): Promise<void> {
		await this.rewrite(task, completeTask(task, moment().format('YYYY-MM-DD')));
	}

	/** Sets the Task's status symbol (' ', '/', 'x'); 'x' completes it the usual way (done date, next occurrence). */
	async setStatus(task: Task, symbol: string): Promise<void> {
		if (symbol === 'x' || symbol === 'X') await this.complete(task);
		else await this.rewrite(task, [statusLine(task, symbol)]);
	}

	/** Rewrites the Task's priority. */
	async setPriority(task: Task, priority: Priority): Promise<void> {
		await this.rewrite(task, [priorityLine(task, priority)]);
	}

	/** Puts the Task on `day` at `range`: writes the time range into its text and ⏳ that day. */
	async placeTimeBlock(task: Task, day: string, range: TimeRange): Promise<void> {
		await this.rewrite(task, [timeBlockLine(task, day, range)]);
	}

	/** Moves the Task to another day: changes the date that placed it (⏳, else 📅), keeping any time range. */
	async reschedule(task: Task, day: string): Promise<void> {
		await this.rewrite(task, [serializeTask({ ...task, ...movedDates(task, day) })]);
	}

	/** Rewrites the dates of a Roadmap bar dragged to `start`..`end` (inclusive days). */
	async setBarDates(task: Task, start: string, end: string): Promise<void> {
		await this.rewrite(task, [roadmapDatesLine(task, start, end)]);
	}

	/** Adds `reminder` to the Task's line as `[remind:: …]`. */
	async addReminder(task: Task, reminder: Reminder): Promise<void> {
		const next = withReminder(task, reminder);
		if (next === task) return;
		await this.rewrite(task, [serializeTask(next)]);
		new Notice(`Reminder added: ${formatReminder(reminder)}`);
	}

	/** Takes `reminder` off the Task's line. */
	async removeReminder(task: Task, reminder: Reminder): Promise<void> {
		const spec = formatReminder(reminder);
		await this.rewrite(task, [serializeTask({ ...task, reminders: task.reminders.filter((r) => formatReminder(r) !== spec) })]);
	}

	/** Postpones the Task: its Start, Scheduled and Due dates move later (see `postponeTask`). */
	async postpone(task: Task, by: PostponeBy): Promise<void> {
		await this.rewrite(task, [postponeLine(task, by, moment().format('YYYY-MM-DD'), moment)]);
	}

	/** Pins or unpins the Task (`[pinned:: true]` on its line). */
	async pin(task: Task, on: boolean): Promise<void> {
		await this.rewrite(task, [serializeTask({ ...task, pinned: on })]);
	}

	/** Clocks the Task in or out. Clocking in clocks out every other Task that is running (`all` = the known Tasks). */
	async clock(task: Task, on: boolean, all: readonly Task[] = []): Promise<void> {
		const now = new Date();
		if (on) {
			for (const other of all) {
				if (isClockedIn(other) && !(other.path === task.path && other.lineNumber === task.lineNumber)) await this.rewrite(other, [clockLine(other, false, now)]);
			}
		}
		await this.rewrite(task, [clockLine(task, on, now)]);
	}

	/** Makes `blocked` depend on `blocker`: `blocker` gets an id when it has none, `blocked` gets it in ⛔. */
	async addBlocker(blocked: Task, blocker: Task, all: readonly Task[]): Promise<void> {
		const next = addBlocker(blocked, blocker, all);
		if (!next) {
			new Notice('A task cannot block itself.');
			return;
		}
		if (next.blocker.id !== blocker.id) await this.rewrite(blocker, [serializeTask(next.blocker)]);
		await this.rewrite(blocked, [serializeTask(next.blocked)]);
	}

	/** Adds a captured Task to the end of `day`'s Daily note, creating the note when needed. */
	async capture(input: CaptureInput, day: string): Promise<boolean> {
		const line = captureLine({ scheduled: day, ...input });
		if (!line) return false;
		const file = await this.journal.ensureNote('day', moment(day, 'YYYY-MM-DD'));
		if (!file) return false;
		await this.app.vault.process(file, (data) => appendLine(data, line));
		return true;
	}

	private async rewrite(task: Task, lines: string[]): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(task.path);
		if (!(file instanceof TFile)) return;
		let ok = true;
		await this.app.vault.process(file, (data) => {
			const next = replaceTaskLine(data, task, lines);
			if (next === null) {
				ok = false;
				return data;
			}
			return next;
		});
		if (!ok) new Notice(CHANGED);
	}
}
