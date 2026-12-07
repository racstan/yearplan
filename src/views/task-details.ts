// The task details window: what a Task says (status, priority, dates, recurrence, estimate, Reminders, tags, where
// it lives), with Mark done, Add reminder and Open note. Opened by tapping or clicking a Task anywhere in the view.
import { Modal, setIcon, type App } from 'obsidian';
import { m as moment } from '../journal/moment';
import { formatEstimate, formatReminder } from '../tasks/fields';
import { blockersOf, progressOf } from '../tasks/hierarchy';
import { recurrenceToText } from '../tasks/recurrence-rule';
import { formatRunning, runningMinutes, runningTasks } from '../tasks/time-tracking';
import { isDone, type Task } from '../tasks/task';
import { defaultViewState } from './view-state';
import { BlockerPicker } from './blocker-picker';
import { POSTPONE_CHOICES, showReminderMenu } from './reminder-menu';
import { stripTimeRange } from './time-block';
import type { TaskActions } from './task-actions';
import type { ViewContext } from './view-context';

const STATUS_NAMES: Record<Task['status']['type'], string> = {
	TODO: 'To do',
	IN_PROGRESS: 'In progress',
	DONE: 'Done',
	CANCELLED: 'Cancelled',
};

const PRIORITY_NAMES: Record<Task['priority'], string> = {
	highest: 'Highest',
	high: 'High',
	medium: 'Medium',
	none: 'None',
	low: 'Low',
	lowest: 'Lowest',
};

/** Ctrl/Cmd+click opens the note at the Task's line; any other click or tap opens the task details window. */
export function openTask(task: Task, ctx: ViewContext, e?: MouseEvent): void {
	if ((e && (e.ctrlKey || e.metaKey)) || !ctx.taskDetails) void ctx.actions.open(task, true);
	else new TaskDetailsModal(task, ctx).open();
}

/**
 * Opens the task details window outside the yearplan view (from a Reminder notice): builds the minimal context the
 * window and the Reminder menu read. `reminderTime` is 'HH:mm'. `extra` carries the switches of the extras and the
 * known Tasks (for subtask progress, blockers and clocking).
 */
export function openTaskDetails(app: App, task: Task, actions: TaskActions, reminderTime: string, reminders = true, extra: Partial<ViewContext> = {}): void {
	new TaskDetailsModal(task, standaloneContext(app, actions, reminderTime, reminders, { tasks: [task], ...extra })).open();
}

/** A ViewContext for places outside the yearplan view (Reminder notice, query blocks): every switch off unless `extra` sets it. */
export function standaloneContext(app: App, actions: TaskActions, reminderTime: string, reminders: boolean, extra: Partial<ViewContext> = {}): ViewContext {
	const today = moment().format('YYYY-MM-DD');
	return {
		m: moment,
		today,
		date: today,
		tasks: [],
		actions,
		app,
		reminderTime,
		reminders,
		quickCapture: false,
		taskDetails: true,
		naturalDates: false,
		postpone: false,
		subtasks: false,
		dependencies: false,
		timeTracking: false,
		pinned: false,
		yearHeatmap: false,
		goTo: () => {},
		capture: () => {},
		view: defaultViewState(),
		patchView: () => {},
		isFolded: () => false,
		setFolded: () => {},
		...extra,
	};
}

export class TaskDetailsModal extends Modal {
	constructor(
		private readonly task: Task,
		private readonly ctx: ViewContext,
	) {
		super(ctx.app);
	}

	onOpen(): void {
		const { task, ctx } = this;
		this.modalEl.addClass('yearplan-details');
		this.setTitle(stripTimeRange(task.description) || task.description || 'Task');
		const el = this.contentEl;

		const list = el.createDiv({ cls: 'yearplan-details-list' });
		const row = (icon: string, label: string, value: string | null | undefined) => {
			if (!value) return;
			const r = list.createDiv({ cls: 'yearplan-details-row' });
			setIcon(r.createSpan({ cls: 'yearplan-details-icon' }), icon);
			r.createSpan({ cls: 'yearplan-details-label', text: label });
			r.createSpan({ cls: 'yearplan-details-value', text: value });
		};
		const date = (iso: string | null) => (iso ? ctx.m(iso, 'YYYY-MM-DD').format('ddd D MMM YYYY') : null);
		const overdue = !isDone(task) && task.dueDate !== null && task.dueDate < ctx.today;

		row('circle-check', 'Status', STATUS_NAMES[task.status.type]);
		if (task.priority !== 'none') row('flag', 'Priority', PRIORITY_NAMES[task.priority]);
		row('play', 'Start', date(task.startDate));
		row('calendar-clock', 'Scheduled', date(task.scheduledDate));
		row(overdue ? 'calendar-x' : 'calendar', 'Due', task.dueDate ? `${date(task.dueDate)}${overdue ? ' · Overdue' : ''}` : null);
		row('check', 'Done', date(task.doneDate));
		row('ban', 'Cancelled', date(task.cancelledDate));
		row('repeat', 'Recurrence', task.recurrence ? recurrenceToText(task.recurrence) : null);
		row('timer', 'Effort estimate', task.estimateMinutes !== null ? formatEstimate(task.estimateMinutes) : null);
		if (ctx.reminders) row('bell', task.reminders.length === 1 ? 'Reminder' : 'Reminders', task.reminders.map(formatReminder).join(', ') || null);
		if (ctx.subtasks) {
			const { done, total } = progressOf(task, ctx.tasks);
			if (total > 0) row('list-checks', 'Subtasks', `${done} of ${total} done`);
		}
		if (ctx.timeTracking) {
			const running = task.clockStart ? ` · running ${formatRunning(runningMinutes(task, new Date()))}` : '';
			if (task.spentMinutes !== null || running) row('hourglass', 'Time spent', `${formatEstimate(task.spentMinutes ?? 0)}${running}`);
		}
		const blockers = ctx.dependencies ? blockersOf(task, ctx.tasks) : [];
		if (blockers.length > 0) {
			const r = list.createDiv({ cls: 'yearplan-details-row yearplan-details-blocked' });
			setIcon(r.createSpan({ cls: 'yearplan-details-icon' }), 'lock');
			r.createSpan({ cls: 'yearplan-details-label', text: 'Blocked by' });
			const items = r.createEl('ul', { cls: 'yearplan-details-value yearplan-blockers' });
			for (const b of blockers) items.createEl('li', { text: b.description });
		}
		row('tag', 'Tags', task.tags.join(' ') || null);
		const where = task.path.replace(/\.md$/, '') + (task.sectionHeading ? ` › ${task.sectionHeading}` : '');
		row('file-text', 'Note', where);
		if (overdue) list.addClass('is-overdue');

		const buttons = el.createDiv({ cls: 'modal-button-container' });
		if (!isDone(task)) {
			const done = buttons.createEl('button', { cls: 'mod-cta', text: 'Mark done' });
			done.addEventListener('click', () => {
				void ctx.actions.complete(task);
				this.close();
			});
			if (ctx.reminders) {
				const remind = buttons.createEl('button', { text: 'Add reminder' });
				remind.addEventListener('click', (e) => {
					showReminderMenu(task, ctx, e);
					this.close();
				});
			}
		}
		if (!isDone(task) && ctx.dependencies) {
			const block = buttons.createEl('button', { text: 'Blocked by…' });
			block.addEventListener('click', () => {
				this.close();
				new BlockerPicker(ctx.app, task, ctx.tasks, (blocker) => void ctx.actions.addBlocker(task, blocker, ctx.tasks)).open();
			});
		}
		if (!isDone(task) && ctx.timeTracking) {
			const clocked = task.clockStart !== null;
			const clock = buttons.createEl('button', { text: clocked ? 'Clock out' : 'Clock in' });
			clock.addEventListener('click', () => {
				void ctx.actions.clock(task, !clocked, runningTasks(ctx.tasks));
				this.close();
			});
		}
		if (!isDone(task) && ctx.pinned) {
			const pin = buttons.createEl('button', { text: task.pinned ? 'Unpin' : 'Pin' });
			pin.addEventListener('click', () => {
				void ctx.actions.pin(task, !task.pinned);
				this.close();
			});
		}
		if (!isDone(task) && ctx.postpone) {
			const post = el.createDiv({ cls: 'yearplan-details-postpone' });
			buttons.before(post);
			post.createSpan({ cls: 'yearplan-details-label', text: 'Postpone' });
			for (const c of POSTPONE_CHOICES) {
				const b = post.createEl('button', { text: c.label });
				b.addEventListener('click', () => {
					void ctx.actions.postpone(task, c.by);
					this.close();
				});
			}
		}
		const open = buttons.createEl('button', { text: 'Open note' });
		open.addEventListener('click', () => {
			this.close();
			void ctx.actions.open(task);
		});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
